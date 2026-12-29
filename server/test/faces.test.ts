import { describe, it, expect, beforeEach } from "vitest";
import { db } from "../src/db.js";
import { sql, eq, and } from "drizzle-orm";
import { createUser, createItem, createPerson } from "./helpers.js";
import { buildApp } from '../src/index.js';
import { persons, faces } from "../src/schema.js";

beforeEach(async () => {
  await db.execute(sql`truncate table items, users restart identity cascade`);
});

describe('PATCH /api/faces/:faceId', () => {
    it('moves the face to an existing person', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const {faceUuids} = await createPerson({userId, itemId, detScores: [0.9], name: 'Mario'});
        const {personId: luigiId, personUuid: luigiUuid} = await createPerson({userId, itemId, detScores: [0.9], name: 'Luigi'});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'PATCH',
            url: `/api/faces/${faceUuids[0]}`,
            payload: { personId: luigiUuid },
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);
        expect(resp.json().data).toEqual({ id: luigiUuid, name: 'Luigi' });

        const [face] = await db.select().from(faces).where(eq(faces.faceUuid, faceUuids[0]));
        expect(face.personId).toBe(luigiId);
        expect(face.excluded).toBe(true);
    });

    it('creates a new person from a free text name', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const {faceUuids} = await createPerson({userId, itemId, detScores: [0.9], name: 'Mario'});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'PATCH',
            url: `/api/faces/${faceUuids[0]}`,
            payload: { name: ' Luigi ' },
            cookies: { token }
        });

        const jsonResp = resp.json();
        expect(resp.statusCode).toBe(200);
        expect(jsonResp.data.name).toBe('Luigi');

        const [luigi] = await db.select().from(persons).where(and(eq(persons.name, 'Luigi'), eq(persons.userId, userId)));
        expect(luigi).toBeDefined();

        const [face] = await db.select().from(faces).where(eq(faces.faceUuid, faceUuids[0]));
        expect(face.personId).toBe(luigi.id);
        expect(jsonResp.data.id).toBe(luigi.personUuid);
        expect(face.excluded).toBe(true);
    });

    it('returns 409 when the name already exists', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        await createPerson({userId, itemId, detScores: [0.9], name: 'Mario'});
        const {faceUuids: luigiUuids, personUuid: luigiUuid} = await createPerson({userId, itemId, detScores: [0.9], name: 'Luigi'});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'PATCH',
            url: `/api/faces/${luigiUuids[0]}`,
            payload: { name: ' MARIO ' },
            cookies: { token }
        });

        expect(resp.statusCode).toBe(409);

        const [luigi] = await db.select().from(persons).where(and(eq(persons.name, 'Luigi'), eq(persons.userId, userId)));
        
        expect(luigi).toBeDefined();
        expect(luigi.personUuid).toEqual(luigiUuid);

        const [face] = await db.select().from(faces).where(eq(faces.faceUuid, luigiUuids[0]));
        expect(face.personId).toBe(luigi.id);
        expect(face.excluded).toBe(false);

        const allPersons = await db.select().from(persons);
        expect(allPersons).toHaveLength(2);
    });

    it('returns 400 when params are both missing', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const {faceUuids} = await createPerson({userId, itemId, detScores: [0.9]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'PATCH',
            url: `/api/faces/${faceUuids[0]}`,
            payload: {},
            cookies: { token }
        });

        expect(resp.statusCode).toBe(400);
    });

    it('returns 400 when params are both present', async () => {
        const {userId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userPhoto'});
        const {faceUuids, personUuid} = await createPerson({userId, itemId, detScores: [0.9]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'PATCH',
            url: `/api/faces/${faceUuids[0]}`,
            payload: {name: 'otherName', personId: personUuid},
            cookies: { token }
        });

        expect(resp.statusCode).toBe(400);
    });

    it('returns 404 for a face of another user', async () => {
        const {userId} = await createUser({});
        const {userId: otherUserId} = await createUser({name: 'otherUser'});

        const {itemId} = await createItem({userId: otherUserId, fileName: 'userPhoto'});
        const {faceUuids, personId} = await createPerson({userId: otherUserId, itemId, detScores: [0.9], name: 'Mario'});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: 'PATCH',
            url: `/api/faces/${faceUuids[0]}`,
            payload: {name: 'Luigi'},
            cookies: { token }
        });

        expect(resp.statusCode).toBe(404);

        const [mario] = await db.select().from(persons).where(and(eq(persons.id, personId), eq(persons.userId, otherUserId)));
        expect(mario.name).toEqual('Mario');

        const [face] = await db.select().from(faces).where(eq(faces.faceUuid, faceUuids[0]));
        expect(face.personId).toEqual(personId);
        expect(face.excluded).toBe(false);
        
        const luigi = await db.select().from(persons).where(and(eq(persons.name, 'Luigi')));
        expect(luigi).toHaveLength(0);
    });
});
