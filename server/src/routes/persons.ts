import type { FastifyPluginCallback } from 'fastify';
import { db } from '../db.js';
import { persons, faces, items } from '../schema.js';
import { eq, desc, or, isNull, and, isNotNull, sql, ne, gt, countDistinct } from 'drizzle-orm';
import { isUuid, toItemDto, itemColumns } from '../utility.js';

export const personsRoutes: FastifyPluginCallback = (app, _opts, done) => {
    app.get('/persons', {preHandler: [app.authenticate]}, async (req, reply) => {
        const userId = req.user.id;
        const { hidden } = req.query as { hidden?: string };
        const showHidden = hidden === 'true';

        const personsList = await db.select({id: persons.id, personUuid: persons.personUuid, name: persons.name, itemCount: countDistinct(items.id)})
                            .from(persons)
                            .innerJoin(faces, eq(faces.personId, persons.id))
                            .innerJoin(items, eq(items.id, faces.itemId))
                            .where(and(eq(persons.userId, userId), eq(persons.hidden, showHidden), isNull(items.deletedAt)))
                            .groupBy(persons.id)
                            .having(or(gt(countDistinct(items.id),1), sql`bool_or(${faces.excluded})`))
                            .orderBy(desc(countDistinct(items.id)));

        const personThumbnail = await db.selectDistinctOn([faces.personId], {personId: faces.personId, fileUuid: items.fileUuid, faceUuid: faces.faceUuid})
                            .from(faces)
                            .innerJoin(items, eq(items.id, faces.itemId))
                            .where(and(eq(items.userId, userId), isNull(items.deletedAt), isNotNull(faces.personId)))
                            .orderBy(faces.personId, desc(faces.detScore));

        const thumbnailMap = new Map<number, string>();
        for (const person of personThumbnail) {
            if (person.personId) thumbnailMap.set(person.personId, `/items/${person.fileUuid}/thumbnail?frameId=${person.faceUuid}`);
        }
        
        return reply.send({data: {persons: personsList.map((p) => ({id: p.personUuid, name: p.name, itemCount: p.itemCount, thumbnail: thumbnailMap.get(p.id) }) ) }});
    });

    app.patch('/persons/:id', {preHandler: [app.authenticate]}, async (req, reply) => {
        const userId = req.user.id;
        const { id: personUuid } = req.params as { id: string };
        const { name, hidden } = (req.body ?? {}) as { name?: unknown, hidden?: unknown };

        if (!isUuid(personUuid)) return reply.code(404).send({message: 'Resource not found'});

        if (name === undefined && hidden === undefined) return reply.code(400).send({message: 'Missing mandatory data'});
        if (name !== undefined && hidden !== undefined) return reply.code(400).send({message: 'Params name and hidden cannot be sent together'});

        const [person] = await db.select({personId: persons.id}).from(persons).where(and(eq(persons.userId, userId), eq(persons.personUuid, personUuid)));
        if (!person) return reply.code(404).send({message: 'Resource not found'});

        if (hidden !== undefined) {
            if (typeof hidden !== 'boolean') return reply.code(400).send({message: 'Param hidden must be a boolean'});

            const [updatedPerson] = await db.update(persons).set({hidden}).where(eq(persons.id, person.personId)).returning({personUuid: persons.personUuid, name: persons.name, hidden: persons.hidden});

            return reply.send({data: { id: updatedPerson.personUuid, name: updatedPerson.name, hidden: updatedPerson.hidden }});
        } 
        else {
            if ((typeof name !== 'string') || !name.trim()) return reply.code(400).send({message: 'Missing mandatory data'});

            const [personExists] = await db.select({personId: persons.id}).from(persons).where(and(eq(persons.userId, userId), sql`lower(${persons.name}) = lower(${name.trim()})`, ne(persons.personUuid, personUuid)) );
            if (personExists) return reply.code(409).send({message: 'Name already in use'});

            const [updatedPerson] = await db.update(persons).set({name: name.trim()}).where(eq(persons.id, person.personId)).returning({personUuid: persons.personUuid, name: persons.name});

            return reply.send({data: { id: updatedPerson.personUuid, name: updatedPerson.name }});
        }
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

        const itemFaces = await db.selectDistinctOn([faces.itemId], {itemId: items.id, itemUuid: items.fileUuid, faceUuid: faces.faceUuid})
                            .from(faces)
                            .innerJoin(items, eq(items.id, faces.itemId))
                            .where(and(eq(items.userId, userId), isNull(items.deletedAt), eq(faces.personId, person.personId)))
                            .orderBy(faces.itemId, desc(faces.detScore));

        const itemFacesMap = new Map<number, string>();
        for (const itemFace of itemFaces) {
            itemFacesMap.set(itemFace.itemId, `/items/${itemFace.itemUuid}/thumbnail?frameId=${itemFace.faceUuid}`);
        }

        return reply.send({data: { items: rows.map((r) => ({...toItemDto(r), thumbnail: itemFacesMap.get(r.id)})) }});
    });

    app.post('/persons/:id/merge', {preHandler: [app.authenticate]}, async (req, reply) => {
        const userId = req.user.id;
        const { id: sourceUuid } = req.params as { id: string };
        const { targetId: targetUuid } = (req.body ?? {}) as { targetId?: unknown };

        if(!isUuid(sourceUuid)) return reply.code(404).send({message: 'Resource not found'});

        if((typeof targetUuid !== 'string') || !isUuid(targetUuid)) return reply.code(400).send({message: 'Missing mandatory data'});

        const [source] = await db.select({personId: persons.id}).from(persons).where(and(eq(persons.userId, userId), eq(persons.personUuid, sourceUuid)));
        if (!source) return reply.code(404).send({message: 'Resource not found'});

        const [target] = await db.select({personId: persons.id, personUuid: persons.personUuid, name: persons.name}).from(persons).where(and(eq(persons.userId, userId), eq(persons.personUuid, targetUuid)));
        if (!target) return reply.code(404).send({message: 'Resource not found'});

        if (source.personId === target.personId) return reply.code(400).send({message: 'Target and source are the same'});

        await db.transaction(async (tx) => {
            await tx.update(faces).set({personId: target.personId}).where(eq(faces.personId, source.personId));
            await tx.delete(persons).where(and(eq(persons.userId, userId), eq(persons.id, source.personId)));
        });

        return reply.send({data: {id: target.personUuid, name: target.name}});
    });

    app.post('/persons/:id/items/:itemId/split', {preHandler: [app.authenticate]}, async (req, reply) => {
        const userId = req.user.id;
        const { id: personUuid, itemId: itemUuid } = req.params as { id: string, itemId: string };

        if(!isUuid(personUuid) || !isUuid(itemUuid)) return reply.code(404).send({message: 'Resource not found'});

        const [person] = await db.select({personId: persons.id}).from(persons).where(and(eq(persons.userId, userId), eq(persons.personUuid, personUuid)));
        if (!person) return reply.code(404).send({message: 'Resource not found'});

        const [item] = await db.select({itemId: items.id})
                        .from(items)
                        .innerJoin(faces, eq(faces.itemId, items.id))
                        .where(and(eq(faces.personId, person.personId), eq(items.fileUuid, itemUuid), isNull(items.deletedAt)));
        
        if (!item) return reply.code(404).send({message: 'Resource not found'});

        const [itemCount] = await db.select({ count: countDistinct(items.id)})
                        .from(items)
                        .innerJoin(faces, eq(faces.itemId, items.id))
                        .where(and(eq(faces.personId, person.personId), isNull(items.deletedAt)));

        if (itemCount.count <= 1) return reply.code(400).send({message: 'Cannot split the only item of a person'});

        const newPerson = await db.transaction(async (tx) => {
            const [np] = await tx.insert(persons).values({userId}).returning({personId: persons.id, personUuid: persons.personUuid});
            await tx.update(faces).set({personId: np.personId, excluded: true}).where(and(eq(faces.personId, person.personId), eq(faces.itemId, item.itemId)));
            return {personId: np.personId, personUuid: np.personUuid};
        });

        return reply.send({data: {id: newPerson.personUuid, name: null}});
    });

    app.get('/persons/names', {preHandler: [app.authenticate]}, async (req, reply) => {
        const userId = req.user.id;
        const personList = await db.select({personUuid: persons.personUuid, personId: persons.id, name: persons.name, hidden: persons.hidden}).from(persons)
                            .where(and(eq(persons.userId, userId), isNotNull(persons.name)))
                            .orderBy(persons.name);
        
        const personThumbnail = await db.selectDistinctOn([faces.personId], {personId: faces.personId, fileUuid: items.fileUuid, faceUuid: faces.faceUuid})
                            .from(faces)
                            .innerJoin(items, eq(items.id, faces.itemId))
                            .where(and(eq(items.userId, userId), isNull(items.deletedAt), isNotNull(faces.personId)))
                            .orderBy(faces.personId, desc(faces.detScore));

        const thumbnailMap = new Map<number, string>();
        for (const person of personThumbnail) {
            if (person.personId) thumbnailMap.set(person.personId, `/items/${person.fileUuid}/thumbnail?frameId=${person.faceUuid}`);
        }

        return reply.send({data: {persons: personList.map((p) => ({id: p.personUuid, name: p.name, hidden: p.hidden, thumbnail: thumbnailMap.get(p.personId) })) }});
    });

    done();
}