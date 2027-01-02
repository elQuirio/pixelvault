import { describe, it, expect, beforeEach } from "vitest";
import { db } from "../src/db.js";
import { sql } from "drizzle-orm";
import { buildApp } from '../src/index.js';
import { createUser, createItem } from "./helpers.js";

beforeEach(async () => {
    await db.execute(sql`truncate table items, users restart identity cascade`);
});

describe('GET /api/locations', () => {

    it('returns 401 without login', async () => {
        const app = await buildApp();
        const resp = await app.inject({
            method: "GET",
            url: `/api/locations`,
        });
        expect(resp.statusCode).toBe(401);
    });

    it('returns only items with a location', async () => {
        const app = await buildApp();
        const { userId } = await createUser({});
        const token = app.jwt.sign({id: userId});

        const {itemUuid: itemUuid1} = await createItem({userId, fileName: 'userItem1', latitude: 45.3, longitude: 9});
        await createItem({userId, fileName: 'userItem2'});

        const resp = await app.inject({
            method: "GET",
            url: `/api/locations`,
            cookies: { token }
        });
        expect(resp.statusCode).toBe(200);
        const respJson = resp.json().data.locations;
        expect(respJson).toEqual([{ id: itemUuid1, latitude: 45.3, longitude: 9, itemType: 'image', thumbnail: `/items/${itemUuid1}/thumbnail` }]);
    });

    it('does not return trashed items', async () => {
        const app = await buildApp();
        const { userId } = await createUser({});
        const token = app.jwt.sign({id: userId});

        const {itemUuid: itemUuid1} = await createItem({userId, fileName: 'userItem', latitude: 45.3, longitude: 9});
        await createItem({userId, fileName: 'deletedItem', latitude: 45.3, longitude: 9, deletedAt: new Date() });

        const resp = await app.inject({
            method: "GET",
            url: `/api/locations`,
            cookies: { token }
        });
        expect(resp.statusCode).toBe(200);
        const respJson = resp.json().data.locations;
        expect(respJson).toEqual([{ id: itemUuid1, latitude: 45.3, longitude: 9, itemType: 'image', thumbnail: `/items/${itemUuid1}/thumbnail` }]);
    });

    it('does not return items of other users', async () => {
        const app = await buildApp();
        const { userId } = await createUser({email: 'userEmail', name: 'userName'});
        const { userId: otherUserId } = await createUser({email: 'otherUserEmail', name: 'otherUserName'});
        const token = app.jwt.sign({id: userId});

        const {itemUuid: itemUuid1} = await createItem({userId, fileName: 'userItem', latitude: 45.3, longitude: 9});
        await createItem({userId: otherUserId, fileName: 'otherUserItem', latitude: 40, longitude: 10});

        const resp = await app.inject({
            method: "GET",
            url: `/api/locations`,
            cookies: { token }
        });
        expect(resp.statusCode).toBe(200);
        const respJson = resp.json().data.locations;
        expect(respJson).toEqual([{ id: itemUuid1, latitude: 45.3, longitude: 9, itemType: 'image', thumbnail: `/items/${itemUuid1}/thumbnail` }]);
    });

});


describe('GET /api/locations/items', () => {
    const bounds = 'minLatitude=45&maxLatitude=46&minLongitude=9&maxLongitude=10';

    it('returns 400 without bounds', async () => {
        const app = await buildApp();
        const { userId } = await createUser({});
        const token = app.jwt.sign({id: userId});

        const resp = await app.inject({
            method: "GET",
            url: `/api/locations/items`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(400);
    });

    it('returns only items inside the bounds', async () => {

        const app = await buildApp();
        const { userId } = await createUser({});
        const token = app.jwt.sign({id: userId});

        const {itemUuid: itemInsideUuid} = await createItem({userId, fileName: 'insideItem', latitude: 45.5, longitude: 9.5});
        await createItem({userId, fileName: 'outsideItem', latitude: 49, longitude: 15});

        const resp = await app.inject({
            method: "GET",
            url: `/api/locations/items?${bounds}`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);

        const respJson = resp.json();

        expect(respJson.data.items).toHaveLength(1);
        expect(respJson.data.items[0].id).toBe(itemInsideUuid);
    });

    it('does not return trashed items', async () => {
        const app = await buildApp();
        const { userId } = await createUser({});
        const token = app.jwt.sign({id: userId});

        const {itemUuid} = await createItem({userId, fileName: 'item', latitude: 45.5, longitude: 9.5});
        await createItem({userId, fileName: 'deletedItem', latitude: 45.5, longitude: 9.5, deletedAt: new Date()});

        const resp = await app.inject({
            method: "GET",
            url: `/api/locations/items?${bounds}`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);

        const respJson = resp.json();

        expect(respJson.data.items).toHaveLength(1);
        expect(respJson.data.items[0].id).toBe(itemUuid);
    });

    it('does not return items of other users', async () => {
        const app = await buildApp();
        const { userId } = await createUser({email: 'userEmail', name: 'user'});
        const { userId: otherUserId } = await createUser({email: 'otherUserEmail', name: 'otherUser'});
        const token = app.jwt.sign({id: userId});

        const {itemUuid} = await createItem({userId, fileName: 'item', latitude: 45.5, longitude: 9.5});
        await createItem({userId: otherUserId, fileName: 'otherUserItem', latitude: 45.5, longitude: 9.5});

        const resp = await app.inject({
            method: "GET",
            url: `/api/locations/items?${bounds}`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);

        const respJson = resp.json();

        expect(respJson.data.items).toHaveLength(1);
        expect(respJson.data.items[0].id).toBe(itemUuid);
    });
});