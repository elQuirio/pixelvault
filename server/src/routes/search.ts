import type { FastifyPluginCallback } from 'fastify';
import { db } from "../db.js";
import { items, itemTags, tags, videoFrames } from "../schema.js";
import { eq, asc, desc, and, isNull, isNotNull, cosineDistance, exists, inArray, sql } from "drizzle-orm";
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

    const conditions = [eq(items.userId, userId), isNull(items.deletedAt)];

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

    let rows;

    if (embedding) {
      const orderBy = asc(cosineDistance(items.itemVector, embedding));

      const queryFoto = db.select({id: items.id, 
                                  fileUuid: items.fileUuid, 
                                  itemType: items.itemType, 
                                  originalName: items.originalName,
                                  visibleName: items.visibleName,
                                  size: items.size,
                                  createdAt: items.createdAt,
                                  metadata: items.metadata,
                                  embeddingStatus: items.embeddingStatus,
                                  viewCount: items.viewCount,
                                  lastViewedAt: items.lastViewedAt,
                                  matchTime: sql<number | null>`null`,
                                  frameUuid: sql<string | null>`null`,
                                  distance: cosineDistance(items.itemVector, embedding).mapWith(Number),
                                  })
                          .from(items)
                          .where(and(...conditions, isNotNull(items.itemVector)))
                          .orderBy(orderBy)
                          .limit(100);
              
      const queryVideo = db.selectDistinctOn([videoFrames.itemId], {id: items.id, 
                                                                          fileUuid: items.fileUuid, 
                                                                          itemType: items.itemType, 
                                                                          originalName: items.originalName,
                                                                          visibleName: items.visibleName,
                                                                          size: items.size,
                                                                          createdAt: items.createdAt,
                                                                          metadata: items.metadata,
                                                                          embeddingStatus: items.embeddingStatus,
                                                                          viewCount: items.viewCount,
                                                                          lastViewedAt: items.lastViewedAt,
                                                                          matchTime: videoFrames.frameTime,
                                                                          frameUuid: videoFrames.frameUuid,
                                                                          distance: cosineDistance(videoFrames.frameVector, embedding).mapWith(Number),
                                                                  }).from(videoFrames)
                                                                    .innerJoin(items, eq(items.id, videoFrames.itemId))
                                                                    .where(and(...conditions))
                                                                    .orderBy(videoFrames.itemId, asc(cosineDistance(videoFrames.frameVector, embedding)));
      
      rows = (await Promise.all([queryFoto, queryVideo])).flat().sort((a, b) => a.distance - b.distance).slice(0, 100);

    } else {
      const orderBy = desc(items.createdAt);
      const query = db.select({id: items.id, 
                                  fileUuid: items.fileUuid, 
                                  itemType: items.itemType, 
                                  originalName: items.originalName,
                                  visibleName: items.visibleName,
                                  size: items.size,
                                  createdAt: items.createdAt,
                                  metadata: items.metadata,
                                  embeddingStatus: items.embeddingStatus,
                                  matchTime: sql<number | null>`null`,
                                  frameUuid: sql<string | null>`null`,
                                  viewCount: items.viewCount,
                                  lastViewedAt: items.lastViewedAt,
                                  })
      .from(items)
      .where(and(...conditions))
      .orderBy(orderBy);

      rows = await query;
    }

    const tgs = await db.select({itemId: itemTags.itemId, tagId: tags.tagUuid}).from(itemTags).innerJoin(tags, eq(tags.id, itemTags.tagId)).where(inArray(itemTags.itemId,rows.map((r) => r.id)));

    const tgsMap = new Map<number, string[]>();
    for (const row of tgs) {
      const value  = tgsMap.get(row.itemId);
      tgsMap.set(row.itemId, value ? [...value, row.tagId] : [row.tagId])
    }

    return {data: { items: rows.map((r) => (
      {...toItemDto(r), 
        matchTime: r.matchTime,
        itemTagIds:  tgsMap.get(r.id) ?? [],
        thumbnail: r.frameUuid ? `/items/${r.fileUuid}/thumbnail?frameId=${r.frameUuid}` : toItemDto(r).thumbnail,
      }) )}};
  })

  done();
};


