import type { FastifyPluginCallback } from 'fastify';
import { db } from '../db.js';
import { items, itemTags, tags } from '../schema.js';
import { eq, asc, count, and, isNull } from 'drizzle-orm';


export const tagsRoutes: FastifyPluginCallback = (app, _opts, done) => {

  app.get('/tags', {preHandler: [app.authenticate]}, async (req, reply) => {
    const userId = req.user.id;

    const tgsList = await db.select({ tagId: tags.tagUuid, tagName: tags.tagName, itemCount: count(items.id) }).from(tags).innerJoin(itemTags, eq(itemTags.tagId, tags.id)).innerJoin(items, eq(items.id, itemTags.itemId)).where(and(eq(tags.userId, userId), isNull(items.deletedAt))).groupBy(tags.id, tags.tagUuid, tags.tagName).orderBy(asc(tags.tagName));

    return reply.send({ data: { tags: tgsList}})
  })

  done();
};
