import type { FastifyPluginCallback } from 'fastify';
import { db } from '../db.js';
import { persons, faces, items } from '../schema.js';
import { eq, desc, count, isNull, and, isNotNull } from 'drizzle-orm';

export const personsRoutes: FastifyPluginCallback = (app, _opts, done) => {
    app.get('/persons', {preHandler: [app.authenticate]}, async (req, reply) => {
        const userId = req.user.id;

        const personsList = await db.select({id: persons.id, personUuid: persons.personUuid, name: persons.name, faceCount: count(faces.id)})
                            .from(persons)
                            .innerJoin(faces, eq(faces.personId, persons.id))
                            .where(eq(persons.userId, userId))
                            .groupBy(persons.id)
                            .orderBy(desc(count(faces.id)));

        const personThumbnail = await db.selectDistinctOn([faces.personId], {personId: faces.personId, fileUuid: items.fileUuid, faceUuid: faces.faceUuid})
                            .from(faces)
                            .innerJoin(items, eq(items.id, faces.itemId))
                            .where(and(eq(items.userId, userId), isNull(items.deletedAt), isNotNull(faces.personId)))
                            .orderBy(faces.personId, desc(faces.detScore));

        const thumbnailMap = new Map<number, string>();
        for (const person of personThumbnail) {
            if (person.personId) thumbnailMap.set(person.personId, `/items/${person.fileUuid}/thumbnail?frameId=${person.faceUuid}`);
        }
        
        return reply.send({data: {persons: personsList.map((p) => ({id: p.personUuid, name: p.name, faceCount: p.faceCount, thumbnail: thumbnailMap.get(p.id) }) ) }});

    });

    done();
}