import { db } from "../src/db";
import { describe, it, beforeEach, expect } from "vitest";
import { sql, eq } from "drizzle-orm";
import { buildApp } from '../src/index.js';
import { createItem, createTag, createUser, linkTag, seed } from "./helpers.js";
import { items } from "../src/schema.js";


beforeEach(async () => {
  await db.execute(sql`truncate table items, users, tags, item_tags restart identity cascade`);
});


describe('GET /api/tags', () => {
    
    it('returns 401 without a token', async () => {
        const app = await buildApp();
        const resp = await app.inject({
            method: "GET",
            url: "/api/tags",
        });
        expect(resp.statusCode).toBe(401);
    });

    it('returns only the tags of the current user, sorted by name', async () => {
        const {userId} = await seed();
        const {userId: otherUserId} = await createUser({});
        const {itemId} = await createItem({userId, fileName: 'userItem'});
        await createTag({userId, itemId, tagName: 'tagA'});
        await createTag({userId, itemId, tagName: 'tagB'});
        await createTag({userId, itemId, tagName: 'tagD'});
        await createTag({userId: otherUserId, tagName: 'tagC'});
        
        const app = await buildApp();
        const token = app.jwt.sign({id: userId})
        const resp = await app.inject({
            method: "GET",
            url: "/api/tags",
            cookies: { token }
        });
        expect(resp.statusCode).toBe(200);
        const jsonResp = resp.json();
        expect(jsonResp.data.tags.map((t: {tagId: string, tagName: string}) => t.tagName)).toEqual(['tagA', 'tagB', 'tagD']);
    });

    it('returns the item count of each tag', async () => {
        const {userId} = await seed();
        const {itemId: itemId1} = await createItem({userId, fileName: 'userItem1'});
        const {itemId: itemId2} = await createItem({userId, fileName: 'userItem2'});
        const {tagId, tagUuid} = await createTag({userId, itemId: itemId1, tagName: 'tagA'});
        await linkTag({itemId: itemId2, tagId });

        const app = await buildApp();
        const token = app.jwt.sign({id: userId})
        const resp = await app.inject({
            method: "GET",
            url: "/api/tags",
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);
        const jsonResp = resp.json();
        const testTag = jsonResp.data.tags.find((t: {tagId: string; tagName: string; itemCount: number;}) => t.tagId === tagUuid);
        expect(testTag.itemCount).toEqual(2);
    });

    it('does not return tags whose items are all in the trash', async () => {
        const {userId} = await seed();
        const {itemId} = await createItem({userId, fileName: 'userItem'});
        await createTag({userId, itemId, tagName: 'userTag'});
        await db.update(items).set({ deletedAt: new Date() }).where(eq(items.id, itemId));

        const app = await buildApp();
        const token = app.jwt.sign({id: userId})
        const resp = await app.inject({
            method: "GET",
            url: "/api/tags",
            cookies: { token }
        });

        expect(resp.statusCode).toBe(200);
        const jsonResp = resp.json();
        expect(jsonResp.data.tags).toEqual([]);
    });
});