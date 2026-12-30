import { describe, it, expect, beforeEach, onTestFinished } from "vitest";
import { db } from "../src/db.js";
import { sql, count, eq } from "drizzle-orm";
import { items } from "../src/schema.js";
import { seed } from "./helpers.js";
import { buildApp } from '../src/index.js';
import { randomUUID } from "node:crypto";
import { writeFile, readdir } from "node:fs/promises";
import { safeUnlink } from "../src/utility.js";
import { join } from "node:path";
import { createUser } from "./helpers.js";
import sharp from "sharp";

beforeEach(async () => {
  await db.execute(sql`truncate table items, users restart identity cascade`);
});


describe('GET /api/items', () => {
  it('it returns 404 when parentId is not uuid', async () => {
    const {userId} = await seed();
    const app = await buildApp();
    const token = app.jwt.sign({id: userId})
    const resp = await app.inject({
      method: "GET",
      url: `/api/items?parentId=123456`,
      cookies: { token }
    });
    expect(resp.statusCode).toBe(404);
  });

  it('it returns 404 when parentId is uuid but does not exist', async () => {
    const parentId = randomUUID();
    const {userId} = await seed();
    const app = await buildApp();
    const token = app.jwt.sign({id: userId})
    const resp = await app.inject({
      method: "GET",
      url: `/api/items?parentId=${parentId}`,
      cookies: { token }
    });
    expect(resp.statusCode).toBe(404);

  });

  it('returns direct children of a folder', async () => {
    const {userId, uuidB, uuidA } = await seed();
    const app = await buildApp();
    const token = app.jwt.sign({id: userId})
    const resp = await app.inject({
      method: "GET",
      url: `/api/items?parentId=${uuidA}`,
      cookies: { token }
    });
    expect(resp.statusCode).toBe(200);
    const jsonResp = resp.json();
    expect(jsonResp.data.items).toHaveLength(1);
    expect(jsonResp.data.items[0].id).toBe(uuidB);
  });
})




describe('GET /api/items/:id/original', () => {
  it('it returns 401 when user is not authenticated', async () => {
    const app = await buildApp();
    const resp = await app.inject({
            method: "GET",
            url: "/api/items/123abc/original",
        });
    expect(resp.statusCode).toBe(401);
  });


  it('it returns 404 when item type is a folder', async () => {
    const {userId, uuidA } = await seed();
    const app = await buildApp();
    const token = app.jwt.sign({id: userId})
    const resp = await app.inject({
      method: "GET",
      url: `/api/items/${uuidA}/original`,
      cookies: { token }
    });
    expect(resp.statusCode).toBe(404);
  });

  it('it returns 404 when itemId is not a valid uuid', async () => {
    const {userId} = await seed();
    const app = await buildApp();
    const token = app.jwt.sign({id: userId})
    const resp = await app.inject({
      method: "GET",
      url: `/api/items/abcdefg/original`,
      cookies: { token }
    });
    expect(resp.statusCode).toBe(404);
  });

  it('returns a 404 when item is not found', async () => {
    const itemId = randomUUID();
    const {userId} = await seed();
    const app = await buildApp();
    const token = app.jwt.sign({id: userId})
    const resp = await app.inject({
      method: "GET",
      url: `/api/items/${itemId}/original`,
      cookies: { token }
    });
    expect(resp.statusCode).toBe(404);

  });


  it('it returns a 404 when other user content is requested', async () => {
    const app = await buildApp();
    const {userId} = await createUser({});
    const {uuidC} = await seed();
    const token = app.jwt.sign({id: userId});
    const dir = join(process.env.STORAGE_DIR!, 'uploads', 'originals');
    const filePath = join(dir, `${uuidC}.jpeg`);
    await writeFile(filePath, 'contenuto di prova');
    onTestFinished(() => safeUnlink(filePath));
    const resp = await app.inject({
      method: "GET",
      url: `/api/items/${uuidC}/original`,
      cookies: { token }
    });
    expect(resp.statusCode).toBe(404);
  });


  it('it returns correct file content', async () => {
    const {userId, uuidC } = await seed();
    const app = await buildApp();
    const dir = join(process.env.STORAGE_DIR!, 'uploads', 'originals');
    const filePath = join(dir, `${uuidC}.jpeg`);
    await writeFile(filePath, 'contenuto di prova');
    onTestFinished(() => safeUnlink(filePath));
    const token = app.jwt.sign({id: userId})
    const resp = await app.inject({
      method: "GET",
      url: `/api/items/${uuidC}/original`,
      cookies: { token }
    });
    expect(resp.statusCode).toBe(200);
    expect(resp.body).toBe('contenuto di prova');
  });

});



describe('GET /api/items/:id/thumbnail', () => {
  it('it returns 401 when user is not authenticated', async () => {

    const app = await buildApp();
    const resp = await app.inject({
            method: "GET",
            url: "/api/items/123abc/thumbnail",
        });
    expect(resp.statusCode).toBe(401);
  });


  it('it returns 404 when item type is not video or image', async () => {
    const {userId, uuidA } = await seed();
    const app = await buildApp();
    const token = app.jwt.sign({id: userId})
    const resp = await app.inject({
      method: "GET",
      url: `/api/items/${uuidA}/thumbnail`,
      cookies: { token }
    });
    expect(resp.statusCode).toBe(404);
  });

  it('it returns 404 when itemId is not a valid uuid', async () => {
    const {userId} = await seed();
    const app = await buildApp();
    const token = app.jwt.sign({id: userId})
    const resp = await app.inject({
      method: "GET",
      url: `/api/items/abcdefg/thumbnail`,
      cookies: { token }
    });
    expect(resp.statusCode).toBe(404);
  });

  it('returns a 404 when item is not found', async () => {
    const itemId = randomUUID();
    const {userId} = await seed();
    const app = await buildApp();
    const token = app.jwt.sign({id: userId})
    const resp = await app.inject({
      method: "GET",
      url: `/api/items/${itemId}/thumbnail`,
      cookies: { token }
    });
    expect(resp.statusCode).toBe(404);

  });

  it('it returns a 404 when other user content is requested', async () => {
    const app = await buildApp();
    const {userId} = await createUser({});
    const {uuidC} = await seed();
    const token = app.jwt.sign({id: userId});
    const dir = join(process.env.STORAGE_DIR!, 'uploads', 'thumbnails');
    const filePath = join(dir, `${uuidC}.webp`);
    await writeFile(filePath, 'contenuto di prova');
    onTestFinished(() => safeUnlink(filePath));
    const resp = await app.inject({
      method: "GET",
      url: `/api/items/${uuidC}/thumbnail`,
      cookies: { token }
    });
    expect(resp.statusCode).toBe(404);
  });

  it('it returns correct file content', async () => {
    const app = await buildApp();
    const {userId, uuidC } = await seed();
    const dir = join(process.env.STORAGE_DIR!, 'uploads', 'thumbnails');
    const filePath = join(dir, `${uuidC}.webp`);
    await writeFile(filePath, 'contenuto di prova');
    onTestFinished(() => safeUnlink(filePath));
    const token = app.jwt.sign({id: userId})
    const resp = await app.inject({
      method: "GET",
      url: `/api/items/${uuidC}/thumbnail`,
      cookies: { token }
    });
    expect(resp.statusCode).toBe(200);
    expect(resp.body).toBe('contenuto di prova');
  });

})

describe('POST /api/upload', () => {
  it('removes every file written to disk when processing fails', async () => {
    const app = await buildApp();
    const { userId } = await createUser({});
    const token = app.jwt.sign({id: userId});
    const originalsDir = join(process.env.STORAGE_DIR!, 'uploads', 'originals');
    const thumbnailsDir = join(process.env.STORAGE_DIR!, 'uploads', 'thumbnails');
    const originalsBefore = (await readdir(originalsDir)).sort();
    const thumbnailsBefore = (await readdir(thumbnailsDir)).sort();

    // fake mp4: a valid "ftyp" header so it is detected as video, then garbage so ffmpeg fails
    const fakeVideo = Buffer.concat([
      Buffer.from([0x00, 0x00, 0x00, 0x18]),
      Buffer.from('ftypisom'),
      Buffer.from([0x00, 0x00, 0x02, 0x00]),
      Buffer.from('isomiso2'),
      Buffer.alloc(2048, 0xab),
    ]);
    const boundary = 'testboundary';
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="broken.mp4"\r\nContent-Type: video/mp4\r\n\r\n`),
      fakeVideo,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const resp = await app.inject({
      method: 'POST',
      url: '/api/upload',
      cookies: { token },
      headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload: body,
    });

    expect(resp.statusCode).toBe(200);
    expect(resp.json().data.uploaded).toEqual([]);
    expect((await readdir(originalsDir)).sort()).toEqual(originalsBefore);
    expect((await readdir(thumbnailsDir)).sort()).toEqual(thumbnailsBefore);
    const [itemsCount] = await db.select({ total: count() }).from(items);
    expect(itemsCount.total).toBe(0);
  });

  it('saves latitude and longitude from the photo gps', async () => {
    const app = await buildApp();
    const { userId } = await createUser({});
    const token = app.jwt.sign({id: userId});

    // 32x32 jpeg with gps exif: 45°30'0" N, 9°12'0" E → 45.5, 9.2
    const jpeg = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#888' }})
      .jpeg()
      .withExif({ IFD3: {
        GPSLatitudeRef: 'N', GPSLatitude: '45/1 30/1 0/1',
        GPSLongitudeRef: 'E', GPSLongitude: '9/1 12/1 0/1',
      } })
      .toBuffer();

    const boundary = 'testboundary';
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="gps.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`),
      jpeg,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const resp = await app.inject({
      method: 'POST',
      url: '/api/upload',
      cookies: { token },
      headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload: body,
    });

    expect(resp.statusCode).toBe(200);
    const [uploaded] = resp.json().data.uploaded;
    onTestFinished(async () => {
      await safeUnlink(join(process.env.STORAGE_DIR!, 'uploads', 'originals', `${uploaded.id}.jpg`));
      await safeUnlink(join(process.env.STORAGE_DIR!, 'uploads', 'thumbnails', `${uploaded.id}.webp`));
    });

    const [saved] = await db.select({ latitude: items.latitude, longitude: items.longitude }).from(items).where(eq(items.fileUuid, uploaded.id));
    expect(saved).toEqual({ latitude: 45.5, longitude: 9.2 });
  });
});
