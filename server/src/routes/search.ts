import type { FastifyPluginCallback } from 'fastify';
import { db } from "../db.js";
import { items, itemTags, tags } from "../schema.js";
import { eq, asc, desc, and, isNull, isNotNull, cosineDistance, exists, inArray } from "drizzle-orm";
import { getEmbedding, toItemDto, isUuid } from "../utility.js";


export const searchRoutes: FastifyPluginCallback = (app, _opts, done) => {
    app.get('/search', {preHandler: [app.authenticate]}, async (req, reply) => {
    const userId = req.user.id;
    const { q: queryString, tags: tagsParam } = req.query as {q?: string, tags?: string};
    const tagList = tagsParam ? tagsParam.split(',') : [];
    const text = queryString?.trim();

    if (!text && tagList.length === 0) return reply.code(400).send({message: 'Missing mandatory data'});
    if (tagList.some((t) => !isUuid(t))) return reply.code(400).send({ message: 'Invalid tag id' });
    
    const embedding = text ? await getEmbedding({type: 'text', value: text}) : null;
    if (text && !embedding) return reply.code(503).send({message: 'Error calling text embedding service'});

    const orderBy = embedding ? asc(cosineDistance(items.itemVector, embedding)) : desc(items.createdAt);
    const conditions = [eq(items.userId, userId), isNull(items.deletedAt)];
    
    if (text) conditions.push(isNotNull(items.itemVector));
    if (tagList.length >0) {
      for (const tagUuid of tagList) {
        conditions.push(exists(
          db.select().from(itemTags)
            .innerJoin(tags, eq(tags.id, itemTags.tagId))
            .where(and(
              eq(itemTags.itemId, items.id),
              eq(tags.tagUuid, tagUuid),
              eq(tags.userId, userId),
            ))
        ));
      }
    }

    const query = db.select({id: items.id, 
                                  fileUuid: items.fileUuid, 
                                  itemType: items.itemType, 
                                  originalName: items.originalName,
                                  visibleName: items.visibleName,
                                  size: items.size,
                                  createdAt: items.createdAt,
                                  metadata: items.metadata,
                                  viewCount: items.viewCount,
                                  lastViewedAt: items.lastViewedAt,
                                  })
    .from(items)
    .where(and(...conditions))
    .orderBy(orderBy);

    const rows = text ? await query.limit(100) : await query;

    const tgs = await db.select({itemId: itemTags.itemId, tagId: tags.tagUuid}).from(itemTags).innerJoin(tags, eq(tags.id, itemTags.tagId)).where(inArray(itemTags.itemId,rows.map((r) => r.id)));

    const tgsMap = new Map<number, string[]>();
    for (const row of tgs) {
      const value  = tgsMap.get(row.itemId);
      tgsMap.set(row.itemId, value ? [...value, row.tagId] : [row.tagId])
    }

    return {data: { items: rows.map((r) => ({...toItemDto(r), itemTagIds:  tgsMap.get(r.id) ?? [] })) }};
  })

  done();
};


