import type { FastifyPluginCallback } from 'fastify';
import { db } from '../db.js';
import { persons, faces, items } from '../schema.js';
import { eq, isNull, and, sql } from 'drizzle-orm';
import { isUuid } from '../utility.js';

export const facesRoutes: FastifyPluginCallback = (app, _opts, done) => {

    app.patch('/faces/:faceId', {preHandler: [app.authenticate]}, async (req, reply) => {
        const userId = req.user.id;
        const { faceId: faceUuid } = req.params as { faceId: string };
        const { personId: personUuid, name } = (req.body ?? {}) as { personId?: unknown, name?: unknown };

        if (!isUuid(faceUuid)) return reply.code(404).send({message: 'Resource not found'});
        if (name === undefined && personUuid === undefined) return reply.code(400).send({message: 'Missing mandatory data'});
        if (name !== undefined && personUuid !== undefined) return reply.code(400).send({message: 'Params personId and name cannot be sent together'});

        const [face] = await db.select({faceId: faces.id, personId: faces.personId})
                        .from(faces).innerJoin(items, eq(items.id, faces.itemId))
                        .where(and(eq(faces.faceUuid, faceUuid), eq(items.userId, userId), isNull(items.deletedAt)));
        if (!face) return reply.code(404).send({message: 'Resource not found'});

        if (personUuid !== undefined) {
            if (typeof personUuid !== 'string' || !isUuid(personUuid)) return reply.code(404).send({message: 'Resource not found'});
            const [person] = await db.select({personId: persons.id, personUuid: persons.personUuid, personName: persons.name})
                        .from(persons)
                        .where(and(eq(persons.userId, userId), eq(persons.personUuid, personUuid)));
            if (!person) return reply.code(404).send({message: 'Resource not found'});
            await db.update(faces).set({personId: person.personId, excluded: true}).where(eq(faces.id, face.faceId));
            return reply.send({data: { id: person.personUuid, name: person.personName }});
        }

        if (typeof name !== 'string' || !name.trim()) return reply.code(400).send({message: 'Missing mandatory data'});
        const [nameExists] = await db.select({personId: persons.id})
                        .from(persons)
                        .where(and(eq(persons.userId, userId), sql`lower(${persons.name}) = lower(${name.trim()})` ));
        if (nameExists) return reply.code(409).send({message: 'Name already in use'});

        const newPerson = await db.transaction(async (tx) => {
            const [p] = await tx.insert(persons).values({userId, name: name.trim()}).returning({personId: persons.id, personUuid: persons.personUuid, name: persons.name});
            await tx.update(faces).set({personId: p.personId, excluded: true}).where(eq(faces.id, face.faceId));
            return p;
        });
        return reply.send({data: { id: newPerson.personUuid, name: newPerson.name }});
    });

    done();
};