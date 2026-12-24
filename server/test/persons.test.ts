import { describe, it, expect, beforeEach } from "vitest";
import { db } from "../src/db.js";
import { sql, eq } from "drizzle-orm";
import { createUser, createItem, createPerson, addFace } from "./helpers.js";
import { buildApp } from '../src/index.js';
import { persons, items, faces } from "../src/schema.js";


beforeEach(async () => {
  await db.execute(sql`truncate table items, users restart identity cascade`);
});

describe('GET /api/persons', () => {
    it('returns the persons of the user with item count and cover', async () => {
        const {userId} = await createUser({});
        const {itemId, itemUuid} = await createItem({userId, fileName: 'userPhoto1'});
        const {personUuid, faceUuids, personId} = await createPerson({userId, itemId, detScores: [0.8, 0.95]});
        const {itemId: itemId2} = await createItem({userId, fileName: 'userPhoto2'});
        await addFace({itemId: itemId2, personId});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'GET',
            url: '/api/persons',
            cookies: { token } 
        });

        expect(resp.statusCode).toBe(200);

        const respPersons = resp.json().data.persons;

        expect(respPersons).toHaveLength(1);
        expect(respPersons[0].id).toEqual(personUuid);
        expect(respPersons[0].itemCount).toBe(2);
        expect(respPersons[0].thumbnail).toEqual(`/items/${itemUuid}/thumbnail?frameId=${faceUuids[1]}`);
    });

    it('returns a manually created person even if it appears in a single item', async () => {
        const {userId} = await createUser({});
        const {itemId, itemUuid} = await createItem({userId, fileName: 'userPhoto1'});
        const {personUuid, faceUuids, personId} = await createPerson({userId, itemId, detScores: [0.95]});

        await db.update(faces).set({excluded: true}).where(eq(faces.personId, personId));

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'GET',
            url: '/api/persons',
            cookies: { token } 
        });

        expect(resp.statusCode).toBe(200);

        const respPersons = resp.json().data.persons;

        expect(respPersons).toHaveLength(1);
        expect(respPersons[0].id).toEqual(personUuid);
        expect(respPersons[0].itemCount).toBe(1);
        expect(respPersons[0].thumbnail).toEqual(`/items/${itemUuid}/thumbnail?frameId=${faceUuids[0]}`);
    });

    it('does not return the persons of a different user', async () => {
        const {userId} = await createUser({name: 'user'});
        const {itemId} = await createItem({userId, fileName: 'userPhoto1'});
        const {personUuid, personId} = await createPerson({userId, itemId, detScores: [0.8, 0.9]});
        const {itemId: itemId2} = await createItem({userId, fileName: 'userPhoto2'});
        await addFace({itemId: itemId2, personId});

        const {userId: otherUserId} = await createUser({name: 'otherUser'});
        const {itemId: otherUserItemId} = await createItem({userId: otherUserId, fileName: 'otherUserPhoto'});
        const {personUuid: otherUserPersonUuid, personId: otherPersonId} = await createPerson({userId: otherUserId, itemId: otherUserItemId, detScores: [0.8, 0.9]});
        const {itemId: otherUserItemId2} = await createItem({userId: otherUserId, fileName: 'userPhoto2'});
        await addFace({itemId: otherUserItemId2, personId: otherPersonId});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'GET',
            url: '/api/persons',
            cookies: { token } 
        });

        expect(resp.statusCode).toBe(200);

        const respPersons = resp.json().data.persons;

        expect(respPersons).toHaveLength(1);
        expect(respPersons[0].id).toEqual(personUuid);
        expect(respPersons.findIndex((p: {id: string}) => p.id === otherUserPersonUuid)).toBe(-1);
    });

    it('filters hidden persons', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto1'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9]});
        const {itemId: itemId2} = await createItem({userId, fileName: 'userPhoto2'});
        await addFace({itemId: itemId2, personId: mario.personId});

        const luigi = await createPerson({userId, itemId, name: 'Luigi', detScores: [0.9]});
        const {itemId: itemId3} = await createItem({userId, fileName: 'userPhoto3'});
        await addFace({itemId: itemId3, personId: luigi.personId});

        await db.update(persons).set({hidden: true}).where(eq(persons.id, luigi.personId));

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp1 = await app.inject({
            method: 'GET',
            url: `/api/persons`,
            cookies: { token },
        });

        expect(resp1.statusCode).toBe(200);
        const jsonResp1 = resp1.json();
        expect(jsonResp1.data.persons.map((p: {id: string}) => p.id)).toEqual([mario.personUuid]);

        const resp2 = await app.inject({
            method: 'GET',
            url: `/api/persons?hidden=true`,
            cookies: { token },
        });

        expect(resp2.statusCode).toBe(200);
        const jsonResp2 = resp2.json();
        expect(jsonResp2.data.persons.map((p: {id: string}) => p.id)).toEqual([luigi.personUuid]);
    });

    it('does not return persons that appear in a single item', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto1'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9]});
        const {itemId: itemId2} = await createItem({userId, fileName: 'userPhoto2'});
        await addFace({itemId: itemId2, personId: mario.personId});

        await createPerson({userId, itemId, name: 'Luigi', detScores: [0.9, 0.8]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp1 = await app.inject({
            method: 'GET',
            url: `/api/persons`,
            cookies: { token },
        });

        expect(resp1.statusCode).toBe(200);
        const jsonResp1 = resp1.json();
        expect(jsonResp1.data.persons.map((p: {id: string}) => p.id)).toEqual([mario.personUuid]);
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

    it('correctly hides a person', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'PATCH',
            url: `/api/persons/${mario.personUuid}`,
            payload: { hidden: true },
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);
        const jsonResp = resp.json();
        expect(jsonResp.data).toEqual({id: mario.personUuid, name: 'Mario', hidden: true});

        const [updated] = await db.select({personId: persons.id, hidden: persons.hidden}).from(persons).where(eq(persons.id, mario.personId));
        expect(updated.hidden).toBe(true);
    });
    
    it('correctly un-hides a person', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9]});

        await db.update(persons).set({hidden: true}).where(eq(persons.id, mario.personId));

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'PATCH',
            url: `/api/persons/${mario.personUuid}`,
            payload: { hidden: false },
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);
        const jsonResp = resp.json();
        expect(jsonResp.data).toEqual({id: mario.personUuid, name: 'Mario', hidden: false});

        const [updated] = await db.select({personId: persons.id, hidden: persons.hidden}).from(persons).where(eq(persons.id, mario.personId));
        expect(updated.hidden).toBe(false);
    });

    it('returns 400 when a wrong parameter is used', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'PATCH',
            url: `/api/persons/${mario.personUuid}`,
            payload: { hidden: 'yes' },
            cookies: { token }
        });

        expect(resp.statusCode).toBe(400);

        const [updated] = await db.select({personId: persons.id, hidden: persons.hidden}).from(persons).where(eq(persons.id, mario.personId));
        expect(updated.hidden).toBe(false);
    });

    it('returns 400 when both parameters are sent', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'PATCH',
            url: `/api/persons/${mario.personUuid}`,
            payload: { hidden: true, name: 'Luigi' },
            cookies: { token }
        });

        expect(resp.statusCode).toBe(400);

        const [updated] = await db.select({personId: persons.id, hidden: persons.hidden, name: persons.name}).from(persons).where(eq(persons.id, mario.personId));
        expect(updated.hidden).toBe(false);
        expect(updated.name).toBe('Mario');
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

    it('uses the best face of the person in each item as thumbnail', async () => {
        const {userId} = await createUser({});
        const {itemId, itemUuid} = await createItem({userId, fileName: 'userPhoto1'});
        const {itemId: itemId2, itemUuid: itemUuid2} = await createItem({userId, fileName: 'userPhoto2'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.8, 0.95]});
        const {faceUuid: item2FaceUuid} = await addFace({itemId: itemId2, personId: mario.personId});
        await createPerson({userId, itemId, name: 'Luigi', detScores: [0.99]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'GET',
            url: `/api/persons/${mario.personUuid}/items`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);
        const respItems: {id: string, thumbnail: string}[] = resp.json().data.items;
        expect(respItems).toHaveLength(2);

        const item1 = respItems.find((i) => i.id === itemUuid);
        const item2 = respItems.find((i) => i.id === itemUuid2);
        expect(item1?.thumbnail).toBe(`/items/${itemUuid}/thumbnail?frameId=${mario.faceUuids[1]}`);
        expect(item2?.thumbnail).toBe(`/items/${itemUuid2}/thumbnail?frameId=${item2FaceUuid}`);
    });

    it('returns the frame time of the best face as matchTime', async () => {
        const {userId} = await createUser({});
        const {itemId: videoId, itemUuid: videoUuid} = await createItem({userId, fileName: 'userVideo'});
        const {itemId: photoId, itemUuid: photoUuid} = await createItem({userId, fileName: 'userPhoto'});
        await db.update(items).set({itemType: 'video', ext: 'mp4'}).where(eq(items.id, videoId));

        const mario = await createPerson({userId, itemId: videoId, name: 'Mario', detScores: [0.8, 0.95]});
        await addFace({itemId: photoId, personId: mario.personId});

        await db.update(faces).set({frameTime: 5}).where(eq(faces.faceUuid, mario.faceUuids[0]));
        await db.update(faces).set({frameTime: 42}).where(eq(faces.faceUuid, mario.faceUuids[1]));

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'GET',
            url: `/api/persons/${mario.personUuid}/items`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);
        const respItems: {id: string, matchTime: number | null}[] = resp.json().data.items;
        expect(respItems).toHaveLength(2);

        const video = respItems.find((i) => i.id === videoUuid);
        const photo = respItems.find((i) => i.id === photoUuid);
        expect(video?.matchTime).toBe(42);
        expect(photo?.matchTime).toBeNull();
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



describe('POST /api/persons/:id/merge', () => {
    it('merges source into target', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9, 0.8]});
        const luigi = await createPerson({userId, itemId, name: 'Luigi', detScores: [0.9]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'POST',
            url: `/api/persons/${mario.personUuid}/merge`,
            payload: { targetId: luigi.personUuid },
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);
        const jsonResp = resp.json();

        expect(jsonResp.data).toEqual({id: luigi.personUuid, name: 'Luigi'});

        const luigiFaces = await db.select().from(faces).where(eq(faces.personId, luigi.personId));
        expect(luigiFaces.map((f) => f.faceUuid).sort()).toEqual([...mario.faceUuids, ...luigi.faceUuids].sort());

        const marioPerson = await db.select().from(persons).where(eq(persons.personUuid, mario.personUuid));
        expect(marioPerson).toHaveLength(0);
    });

    it('returns 400 when source and target are the same', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9, 0.8]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'POST',
            url: `/api/persons/${mario.personUuid}/merge`,
            payload: { targetId: mario.personUuid.toUpperCase() },
            cookies: { token }
        });

        expect(resp.statusCode).toBe(400);

        const marioFaces = await db.select().from(faces).where(eq(faces.personId, mario.personId));
        expect(marioFaces.map((f) => f.faceUuid).sort()).toEqual([...mario.faceUuids].sort());

        const [marioPerson] = await db.select().from(persons).where(eq(persons.id, mario.personId));
        expect(marioPerson.id).toEqual(mario.personId);
    });

    it('returns 404 when target belongs to another user', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9, 0.8]});

        const {userId: otherUserId} = await createUser({name: 'otherUser'});
        const {itemId: otherUserItemId} = await createItem({userId: otherUserId, fileName: 'otherUserPhoto'});
        const luigi = await createPerson({userId: otherUserId, itemId: otherUserItemId, name: 'Luigi', detScores: [0.9]});


        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'POST',
            url: `/api/persons/${mario.personUuid}/merge`,
            payload: { targetId: luigi.personUuid},
            cookies: { token }
        });

        expect(resp.statusCode).toBe(404);

        const marioFaces = await db.select().from(faces).where(eq(faces.personId, mario.personId));
        expect(marioFaces.map((f) => f.faceUuid).sort()).toEqual([...mario.faceUuids].sort());

        const luigiFaces = await db.select().from(faces).where(eq(faces.personId, luigi.personId));
        expect(luigiFaces.map((f) => f.faceUuid).sort()).toEqual([...luigi.faceUuids].sort());

        const [marioPerson] = await db.select().from(persons).where(eq(persons.id, mario.personId));
        expect(marioPerson.id).toEqual(mario.personId);
    });

    it('returns 400 when targetId is missing', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9, 0.8]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'POST',
            url: `/api/persons/${mario.personUuid}/merge`,
            payload: {},
            cookies: { token }
        });

        expect(resp.statusCode).toBe(400);
    });

    it('returns 400 when targetId is invalid', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9, 0.8]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'POST',
            url: `/api/persons/${mario.personUuid}/merge`,
            payload: {targetId: 'not-a-uuid'},
            cookies: { token }
        });

        expect(resp.statusCode).toBe(400);
    });
});

describe('POST /api/persons/:id/items/:itemId/split', () => {
    it('moves the faces of the person in that item to a new unnamed person', async () => {
        const {userId} = await createUser({});
        const {itemId, itemUuid} = await createItem({userId, fileName: 'userPhoto1'});
        const {itemId: itemId2} = await createItem({userId, fileName: 'userPhoto2'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9, 0.8]});
        const {faceUuid: otherItemFaceUuid} = await addFace({itemId: itemId2, personId: mario.personId});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'POST',
            url: `/api/persons/${mario.personUuid}/items/${itemUuid}/split`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);
        const jsonResp = resp.json();
        expect(jsonResp.data.name).toBeNull();
        expect(jsonResp.data.id).not.toBe(mario.personUuid);

        const [newPerson] = await db.select().from(persons).where(eq(persons.personUuid, jsonResp.data.id));
        expect(newPerson.userId).toBe(userId);
        expect(newPerson.name).toBeNull();

        const splitFaces = await db.select().from(faces).where(eq(faces.itemId, itemId));
        expect(splitFaces.map((f) => f.faceUuid).sort()).toEqual([...mario.faceUuids].sort());
        for (const face of splitFaces) {
            expect(face.personId).toBe(newPerson.id);
            expect(face.excluded).toBe(true);
        }

        const [otherItemFace] = await db.select().from(faces).where(eq(faces.faceUuid, otherItemFaceUuid));
        expect(otherItemFace.personId).toBe(mario.personId);
        expect(otherItemFace.excluded).toBe(false);
    });

    it('returns 400 when the item is the only one of the person', async () => {
        const {userId} = await createUser({});
        const {itemId, itemUuid} = await createItem({userId, fileName: 'userPhoto'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9, 0.8]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'POST',
            url: `/api/persons/${mario.personUuid}/items/${itemUuid}/split`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(400);

        const allPersons = await db.select().from(persons);
        expect(allPersons).toHaveLength(1);

        const marioFaces = await db.select().from(faces).where(eq(faces.personId, mario.personId));
        expect(marioFaces).toHaveLength(2);
        for (const face of marioFaces) {
            expect(face.excluded).toBe(false);
        };
    });

    it('returns 404 when the item has no faces of the person', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto1'});
        const {itemId: itemId2, itemUuid: itemUuid2} = await createItem({userId, fileName: 'userPhoto2'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9]});
        await createPerson({userId, itemId: itemId2, name: 'Luigi', detScores: [0.9]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'POST',
            url: `/api/persons/${mario.personUuid}/items/${itemUuid2}/split`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(404);

        const allPersons = await db.select().from(persons);
        expect(allPersons).toHaveLength(2);
    });

    it('returns 404 for a person of another user', async () => {
        const {userId} = await createUser({name: 'user'});
        const {userId: otherUserId} = await createUser({name: 'otherUser'});

        const {itemId: otherItemId, itemUuid: otherItemUuid} = await createItem({userId: otherUserId, fileName: 'otherUserPhoto1'});
        const {itemId: otherItemId2} = await createItem({userId: otherUserId, fileName: 'otherUserPhoto2'});
        
        const mario = await createPerson({userId: otherUserId, itemId: otherItemId, name: 'Mario', detScores: [0.9]});
        await addFace({itemId: otherItemId2, personId: mario.personId});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'POST',
            url: `/api/persons/${mario.personUuid}/items/${otherItemUuid}/split`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(404);

        const marioFaces = await db.select().from(faces).where(eq(faces.personId, mario.personId));
        expect(marioFaces).toHaveLength(2);
    });

    it('returns 404 when the item is in the trash', async () => {
        const {userId} = await createUser({});
        const {itemId, itemUuid} = await createItem({userId, fileName: 'userPhoto1'});
        const {itemId: itemId2} = await createItem({userId, fileName: 'userPhoto2'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9]});
        await addFace({itemId: itemId2, personId: mario.personId});

        await db.update(items).set({deletedAt: new Date()}).where(eq(items.id, itemId));

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'POST',
            url: `/api/persons/${mario.personUuid}/items/${itemUuid}/split`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(404);

        const marioFaces = await db.select().from(faces).where(eq(faces.personId, mario.personId));
        expect(marioFaces).toHaveLength(2);
    });
});


describe('GET /api/persons/names', () => {
    it('returns every named person sorted by name (including hidden and single item persons)', async () => {
        const {userId} = await createUser({});
        const {itemId, itemUuid} = await createItem({userId, fileName: 'userPhoto1'});
        const {itemId: itemId2, itemUuid: itemUuid2} = await createItem({userId, fileName: 'userPhoto2'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9]});
        const luigi = await createPerson({userId, itemId: itemId2, name: 'Luigi', detScores: [0.9]});
        await createPerson({userId, itemId, detScores: [0.9]});

        await db.update(persons).set({hidden: true}).where(eq(persons.id, luigi.personId));

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'GET',
            url: '/api/persons/names',
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);

        const jsonResp = resp.json();

        expect(jsonResp.data.persons).toEqual([
            {id: luigi.personUuid, name: 'Luigi', hidden: true, thumbnail: `/items/${itemUuid2}/thumbnail?frameId=${luigi.faceUuids[0]}`},
            {id: mario.personUuid, name: 'Mario', hidden: false, thumbnail: `/items/${itemUuid}/thumbnail?frameId=${mario.faceUuids[0]}`},
        ]);
    });

    it('does not return the persons of a different user', async () => {
        const {userId} = await createUser({name: 'user'});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9]});

        const {userId: otherUserId} = await createUser({name: 'otherUser'});
        const {itemId: otherItemId} = await createItem({userId: otherUserId, fileName: 'otherUserPhoto'});
        await createPerson({userId: otherUserId, itemId: otherItemId, name: 'Luigi', detScores: [0.9]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'GET',
            url: '/api/persons/names',
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);

        const jsonResp = resp.json();

        expect(jsonResp.data.persons).toHaveLength(1);
        expect(jsonResp.data.persons[0].id).toEqual(mario.personUuid);
    });

    it('returns a person whose items are all in the trash without thumbnail', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const mario = await createPerson({userId, itemId, name: 'Mario', detScores: [0.9]});

        await db.update(items).set({deletedAt: new Date()}).where(eq(items.id, itemId));

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'GET',
            url: '/api/persons/names',
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);

        const jsonResp = resp.json();

        expect(jsonResp.data.persons).toHaveLength(1);
        expect(jsonResp.data.persons[0].id).toEqual(mario.personUuid);
        expect(jsonResp.data.persons[0].thumbnail).toBeUndefined();
    });
});
