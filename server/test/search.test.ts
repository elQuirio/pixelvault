import { describe, it, expect, beforeEach, vi } from "vitest";
import { db } from "../src/db.js";
import { sql, eq } from "drizzle-orm";
import { seed, createUser, createItem, createTag, linkTag, unitVector, createVideo } from "./helpers.js";
import { buildApp } from '../src/index.js';
import { items } from "../src/schema.js";
import { getEmbedding } from "../src/utility.js";


beforeEach(async () => {
  await db.execute(sql`truncate table items, users restart identity cascade`);
});

vi.mock('../src/utility.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utility.js')>();
  return { ...original, getEmbedding: vi.fn() };
});

describe('GET /api/search', () => {
    it('it returns a 400 when query string is missing', async () => {
        const {userId} = await seed();
        const app = await buildApp();
        const token = app.jwt.sign({id: userId})
        const resp = await app.inject({
            method: "GET",
            url: `/api/search?q=`,
            cookies: { token }
        });
        expect(resp.statusCode).toBe(400);
    })

    it('it returns a 503 when no embedding is generated', async () => {
        vi.mocked(getEmbedding).mockResolvedValue(null);
        const {userId} = await seed();
        const app = await buildApp();
        const token = app.jwt.sign({id: userId})
        const resp = await app.inject({
            method: "GET",
            url: `/api/search?q=searchedString`,
            cookies: { token }
        });
        expect(resp.statusCode).toBe(503);
    })

    it('it returns a record with a valid embedding', async () => {
        vi.mocked(getEmbedding).mockResolvedValue(new Array(768).fill(0.5));
        const {userId, idC, uuidC} = await seed();
        await db.update(items).set({itemVector: new Array(768).fill(0.5)}).where(eq(items.id, idC));
        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: "GET",
            url: `/api/search?q=searchedString`,
            cookies: { token }
        });
        const parsedResp = await resp.json();
        expect(resp.statusCode).toBe(200);
        expect(parsedResp.data.items[0].id).toEqual(uuidC);
        expect(parsedResp.data.items).toHaveLength(1);
    });

    it('it returns an empty result when requesting a different user item', async () => {
        vi.mocked(getEmbedding).mockResolvedValue(new Array(768).fill(0.5));
        const {idC } = await seed();
        const { userId: otherUserId } = await createUser({});
        await db.update(items).set({itemVector: new Array(768).fill(0.5)}).where(eq(items.id, idC));
        const app = await buildApp();
        const token = app.jwt.sign({id: otherUserId});
        const resp = await app.inject({
            method: "GET",
            url: `/api/search?q=searchedString`,
            cookies: { token }
        });
        const parsedResp = await resp.json();
        expect(resp.statusCode).toBe(200);
        expect(parsedResp.data.items).toHaveLength(0);
    })


    it('it returns the tags of each item', async () => {
        const {userId} = await createUser({});
        const {itemId: itemId1, itemUuid: itemUuid1} = await createItem({userId, fileName: 'item1'});
        const {tagId: tagId1, tagUuid: tagUuid1} = await createTag({userId, itemId: itemId1, tagName: 'ocean' });
        const {tagUuid: tagUuid2} = await createTag({userId, itemId: itemId1, tagName: 'summer' });
        const {itemId: itemId2, itemUuid: itemUuid2} = await createItem({userId, fileName: 'item2'});
        await linkTag({tagId: tagId1, itemId: itemId2});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: "GET",
            url: `/api/search?tags=${tagUuid1}`,
            cookies: { token }
        });

        const parsedResp = await resp.json();
        expect(resp.statusCode).toBe(200);
        
        const item1 = parsedResp.data.items.find((i: {id: string}) => i.id === itemUuid1);
        expect(item1.itemTagIds).toHaveLength(2);
        expect(item1.itemTagIds).toEqual(expect.arrayContaining([tagUuid1, tagUuid2]));

        const item2 = parsedResp.data.items.find((i: {id: string}) => i.id === itemUuid2);
        expect(item2.itemTagIds).toEqual([tagUuid1]);
    });


    it('it returns an empty tag list when item has no tags', async () => {
        vi.mocked(getEmbedding).mockResolvedValue(new Array(768).fill(0.5));
        const {userId, idC, uuidC} = await seed();
        await db.update(items).set({itemVector: new Array(768).fill(0.5)}).where(eq(items.id, idC));
        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: "GET",
            url: `/api/search?q=searchedString`,
            cookies: { token }
        });
        const parsedResp = await resp.json();
        expect(resp.statusCode).toBe(200);
        expect(parsedResp.data.items[0].id).toEqual(uuidC);
        expect(parsedResp.data.items).toHaveLength(1);

        expect(parsedResp.data.items[0].itemTagIds).toEqual([]);
    });
})




describe('GET /api/search with videos', () => {

    it('returns a video once, with the time of its closest frame', async () => {
        vi.mocked(getEmbedding).mockResolvedValue(unitVector(0));
        const {userId} = await createUser({});
        const {itemUuid} = await createVideo({userId, fileName: 'video', frames: [
            {time: 3, vector: unitVector(1)},
            {time: 12.5, vector: unitVector(0)},
            {time: 20, vector: unitVector(2)},
        ]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({ 
            method: "GET",
            url: `/api/search?q=searchedString`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);
        const parsedResp = resp.json();
        expect(parsedResp.data.items).toHaveLength(1);
        expect(parsedResp.data.items[0].id).toEqual(itemUuid);
        expect(parsedResp.data.items[0].matchTime).toEqual(12.5);
        expect(parsedResp.data.items[0].thumbnail).toContain('?frameId=');
    });

    it('ranks photos and videos together by distance', async () => {
        vi.mocked(getEmbedding).mockResolvedValue(unitVector(0));
        const {userId} = await createUser({});

        const {itemId: photoId, itemUuid: photoUuid} = await createItem({userId, fileName: 'photo'});
        const photoVector = unitVector(0);
        photoVector[1] = 1; // photo halfway between the two videos
        await db.update(items).set({itemVector: photoVector}).where(eq(items.id, photoId));

        const {itemUuid: closeVideoUuid} = await createVideo({userId, fileName: 'closeVideo', frames: [{time: 5, vector: unitVector(0)}]});
        const {itemUuid: farVideoUuid} = await createVideo({userId, fileName: 'farVideo', frames: [{time: 5, vector: unitVector(1)}]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: "GET",
            url: `/api/search?q=searchedString`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);
        const parsedResp = resp.json();
        expect(parsedResp.data.items.map((i: {id: string}) => i.id)).toEqual([closeVideoUuid, photoUuid, farVideoUuid]);
        expect(parsedResp.data.items[1].matchTime).toBeNull();
    });

    it('returns only the videos of the current user', async () => {
        vi.mocked(getEmbedding).mockResolvedValue(unitVector(0));
        const {userId} = await createUser({});
        const {userId: otherUserId} = await createUser({name: 'otherUser'});
        const {itemUuid} = await createVideo({userId, fileName: 'userVideo', frames: [{time: 5, vector: unitVector(0)}]});
        await createVideo({userId: otherUserId, fileName: 'otherUserVideo', frames: [{time: 5, vector: unitVector(0)}]});

        const app = await buildApp();
        const token = app.jwt.sign({id: userId});
        const resp = await app.inject({
            method: "GET",
            url: `/api/search?q=searchedString`,
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);
        expect(resp.json().data.items.map((i: {id: string}) => i.id)).toEqual([itemUuid]);
    });
});