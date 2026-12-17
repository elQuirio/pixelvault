import { describe, it, expect, beforeEach } from "vitest";
import { db } from "../src/db.js";
import { sql, eq, } from "drizzle-orm";
import { createUser, createItem, createPerson } from "./helpers.js";
import { buildApp } from '../src/index.js';
import { persons, items } from "../src/schema.js";


beforeEach(async () => {
  await db.execute(sql`truncate table items, users restart identity cascade`);
});

describe('GET /api/persons', () => {
    it('returns the persons of the user with face count and cover', async () => {
        const {userId} = await createUser({});
        const {itemId, itemUuid} = await createItem({userId, fileName: 'userPhoto'});
        const {personUuid, faceUuids} = await createPerson({userId, itemId, detScores: [0.8, 0.9]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'GET',
            url: '/api/persons',
            cookies: { token } 
        });

        expect(resp.statusCode).toBe(200);

        const persons = resp.json().data.persons;

        expect(persons).toHaveLength(1);
        expect(persons[0].id).toEqual(personUuid);
        expect(persons[0].faceCount).toBe(2);
        expect(persons[0].thumbnail).toEqual(`/items/${itemUuid}/thumbnail?frameId=${faceUuids[1]}`);
    });

    it('does not return the persons of a different user', async () => {
        const {userId} = await createUser({name: 'user'});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const {personUuid} = await createPerson({userId, itemId, detScores: [0.8, 0.9]});

        const {userId: otherUserId} = await createUser({name: 'otherUser'});
        const {itemId: otherUserItemId} = await createItem({userId: otherUserId, fileName: 'userPhoto'});
        const {personUuid: otherUserPersonUuid} = await createPerson({userId: otherUserId, itemId: otherUserItemId, detScores: [0.8, 0.9]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'GET',
            url: '/api/persons',
            cookies: { token } 
        });

        expect(resp.statusCode).toBe(200);

        const persons = resp.json().data.persons;

        expect(persons).toHaveLength(1);
        expect(persons[0].id).toEqual(personUuid);
        expect(persons.findIndex((p: {id: string}) => p.id === otherUserPersonUuid)).toBe(-1);
    });

});

describe('PATCH /api/persons/:id', () => {
    it('correctly renames a person and trims the name', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const {personUuid} = await createPerson({userId, itemId, detScores: [0.8, 0.9], name: 'firstName' });

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'PATCH',
            url: `/api/persons/${personUuid}`,
            cookies: { token },
            payload: { name: ' secondName '},
        });

        expect(resp.statusCode).toBe(200);

        const [saved] = await db.select({name: persons.name}).from(persons).where(eq(persons.personUuid, personUuid));
        expect(saved.name).toEqual('secondName');

        const person = resp.json().data;
        expect(person.id).toEqual(personUuid);
        expect(person.name).toEqual('secondName');
    });


    it('returns 409 when another person already has the same name', async () => {
        const {userId} = await createUser({});

        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const {personUuid} = await createPerson({userId, itemId, detScores: [0.8, 0.9], name: 'otherName' });

        const {itemId: secondItemId} = await createItem({userId, fileName: 'otherUserPhoto'});
        await createPerson({userId, itemId: secondItemId, detScores: [0.8, 0.9], name: 'sameName' });

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'PATCH',
            url: `/api/persons/${personUuid}`,
            cookies: { token },
            payload: { name: ' SAMENAME '},
        });

        expect(resp.statusCode).toBe(409);

        const [saved] = await db.select({name: persons.name}).from(persons).where(eq(persons.personUuid, personUuid));
        expect(saved.name).toEqual('otherName');
    });


    it('returns 404 for a person of another user', async () => {
        const {userId} = await createUser({name: 'user'});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        await createPerson({userId, itemId, detScores: [0.8, 0.9], name: 'originalName'});

        const {userId: otherUserId} = await createUser({name: 'otherUser'});
        const {itemId: otherUserItemId} = await createItem({userId: otherUserId, fileName: 'otherUserPhoto'});
        const {personUuid: otherUserPersonUuid} = await createPerson({userId: otherUserId, itemId: otherUserItemId, detScores: [0.8, 0.9], name: 'otherPersonName'});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'PATCH',
            url: `/api/persons/${otherUserPersonUuid}`,
            cookies: { token },
            payload: { name: 'newName'},
        });

        expect(resp.statusCode).toBe(404);

        const [saved] = await db.select({name: persons.name}).from(persons).where(eq(persons.personUuid, otherUserPersonUuid));
        expect(saved.name).toEqual('otherPersonName');
    });


    it('returns 400 when name is missing or empty', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const {personUuid} = await createPerson({userId, itemId, detScores: [0.8, 0.9], name: 'originalName' });

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp1 = await app.inject({
            method: 'PATCH',
            url: `/api/persons/${personUuid}`,
            cookies: { token },
            payload: { name: '  '},
        });

        expect(resp1.statusCode).toBe(400);

        const resp2 = await app.inject({
            method: 'PATCH',
            url: `/api/persons/${personUuid}`,
            cookies: { token },
            payload: { name: 123},
        });

        expect(resp2.statusCode).toBe(400);


        const resp3 = await app.inject({
            method: 'PATCH',
            url: `/api/persons/${personUuid}`,
            cookies: { token },
        });

        expect(resp3.statusCode).toBe(400);
    });

});


describe('GET /api/persons/:id/items', () => {
    it('returns only the items where the person appears', async () => {
        const {userId} = await createUser({});
        const {itemId, itemUuid} = await createItem({userId, fileName: 'withPerson'});
        const {itemId: otherItemId} = await createItem({userId, fileName: 'withOtherPerson'});
        const {personUuid} = await createPerson({userId, itemId, detScores: [0.9]});
        await createPerson({userId, itemId: otherItemId, detScores: [0.9]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'GET',
            url: `/api/persons/${personUuid}/items`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);
        const items = resp.json().data.items;
        expect(items).toHaveLength(1);
        expect(items[0].id).toEqual(itemUuid);
    });

    it('returns an item once even if the person appears in it multiple times', async () => {
        const {userId} = await createUser({});
        const {itemId, itemUuid} = await createItem({userId, fileName: 'userItem'});
        const {personUuid} = await createPerson({userId, itemId, detScores: [0.9, 0.8, 0.7]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'GET',
            url: `/api/persons/${personUuid}/items`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);

        const jsonItems = resp.json().data.items;
        expect(jsonItems).toHaveLength(1);
        expect(jsonItems[0].id).toEqual(itemUuid);
    });

    it('does not return items in the trash', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userItem'});
        const {personUuid} = await createPerson({userId, itemId, detScores: [0.9]});

        await db.update(items).set({deletedAt: new Date()}).where(eq(items.id, itemId));

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'GET',
            url: `/api/persons/${personUuid}/items`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);

        const jsonItems = resp.json().data.items;
        expect(jsonItems).toHaveLength(0);
    });


    it('returns 404 for a person of another user', async () => {
        const {userId} = await createUser({name: 'user'});

        const {userId: otherUserId} = await createUser({name: 'otherUser'});
        const {itemId: otherUserItemId} = await createItem({userId: otherUserId, fileName: 'otherUserPhoto'});
        const {personUuid: otherUserPersonUuid} = await createPerson({userId: otherUserId, itemId: otherUserItemId, detScores: [0.8, 0.9]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'GET',
            url: `/api/persons/${otherUserPersonUuid}/items`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(404);
    });
});
