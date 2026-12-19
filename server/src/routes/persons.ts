import type { FastifyPluginCallback } from 'fastify';
import { db } from '../db.js';
import { persons, faces, items } from '../schema.js';
import { eq, desc, count, isNull, and, isNotNull, sql, ne } from 'drizzle-orm';
import { isUuid, toItemDto, itemColumns } from '../utility.js';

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

    app.patch('/persons/:id', {preHandler: [app.authenticate]}, async (req, reply) => {
        const userId = req.user.id;
        const { id: personUuid } = req.params as { id: string };
        const { name } = (req.body ?? {}) as { name?: unknown };

        if (!isUuid(personUuid)) return reply.code(404).send({message: 'Resource not found'});
        if (!name || (typeof name !== 'string') || !name.trim()) return reply.code(400).send({message: 'Missing mandatory data'});

        const [person] = await db.select({personId: persons.id}).from(persons).where(and(eq(persons.userId, userId), eq(persons.personUuid, personUuid)));
        if (!person) return reply.code(404).send({message: 'Resource not found'});

        const [personExists] = await db.select({personId: persons.id}).from(persons).where(and(eq(persons.userId, userId), sql`lower(${persons.name}) = lower(${name.trim()})`, ne(persons.personUuid, personUuid)) );
        if (personExists) return reply.code(409).send({message: 'Name already in use'});

        const [updatedPerson] = await db.update(persons).set({name: name.trim()}).where(eq(persons.id, person.personId)).returning({personUuid: persons.personUuid, personName: persons.name});
        
        return reply.send({data: { id: updatedPerson.personUuid, name: updatedPerson.personName }});
    });

    app.get('/persons/:id/items', {preHandler: [app.authenticate]}, async (req, reply) => {
        const userId = req.user.id;
        const { id: personUuid } = req.params as { id: string };
        if (!isUuid(personUuid)) return reply.code(404).send({message: 'Resource not found'});

        const [person] = await db.select({personId: persons.id}).from(persons).where(and(eq(persons.userId, userId), eq(persons.personUuid, personUuid)));
        if (!person) return reply.code(404).send({message: 'Resource not found'});

        const rows = await db.selectDistinct({...itemColumns})
                        .from(faces)
                        .innerJoin(items, eq(faces.itemId, items.id))
                        .where(and(isNull(items.deletedAt), eq(items.userId, userId), eq(faces.personId, person.personId)))
                        .orderBy(desc(items.createdAt));

        return reply.send({data: { items: rows.map(toItemDto) }});
    });

    app.delete('/persons/:id/faces/:faceId', {preHandler: [app.authenticate]}, async (req, reply) => {
        const userId = req.user.id;
        const { id: personUuid, faceId: faceUuid } = req.params as { id: string, faceId: string };
        if (!isUuid(personUuid) || !isUuid(faceUuid)) return reply.code(404).send({message: 'Resource not found'});

        const [person] = await db.select({personId: persons.id}).from(persons).where(and(eq(persons.userId, userId), eq(persons.personUuid, personUuid)));
        if (!person) return reply.code(404).send({message: 'Resource not found'});

        const [face] = await db.select({faceId: faces.id}).from(faces).where(and(eq(faces.personId, person.personId), eq(faces.faceUuid, faceUuid)));
        if (!face) return reply.code(404).send({message: 'Resource not found'});

        await db.update(faces).set({personId: null, excluded: true}).where(eq(faces.id, face.faceId));

        return reply.code(204).send();
    });

    done();
}