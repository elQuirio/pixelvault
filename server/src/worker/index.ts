import "../config.js";
import { db } from "../db.js";
import { eq, asc, and, isNull } from "drizzle-orm";
import { items } from "../schema.js";
import { processVideo } from "./processVideo.js";
import { Client } from "pg";
import { processPhotoFaces, processVideoFaces } from "./processFaces.js";

async function nextPendingVideo() {
    const [nextVideo] = await db.select({itemId: items.id, fileUuid: items.fileUuid, ext: items.ext}).from(items)
        .where(and(eq(items.embeddingStatus, 'pending'), eq(items.itemType, 'video'), isNull(items.deletedAt) ))
        .orderBy(asc(items.createdAt))
        .limit(1);

    return nextVideo;
}

async function nextPendingFace() {
    const [nextFace] = await db.select({itemId: items.id, fileUuid: items.fileUuid, ext: items.ext, itemType: items.itemType, userId: items.userId}).from(items)
        .where(and(eq(items.faceStatus, 'pending'), isNull(items.deletedAt) ))
        .orderBy(asc(items.createdAt))
        .limit(1);

    return nextFace;
}

let running = false;

async function drain() {
    if (running) return;
    running = true;

    try {
        while (true) {
            const nextVideo = await nextPendingVideo();
            if (nextVideo) {
                if (!nextVideo.ext) {
                    await db.update(items).set({embeddingStatus: 'failed'}).where(eq(items.id, nextVideo.itemId));
                } else {
                    await processVideo({itemId: nextVideo.itemId, fileUuid: nextVideo.fileUuid, ext: nextVideo.ext});
                }
                continue;
            }

            const nextFace = await nextPendingFace();
            if (!nextFace) break;

            if (!nextFace.ext) {
                await db.update(items).set({faceStatus: 'failed'}).where(eq(items.id, nextFace.itemId));
            } else {
                if (nextFace.itemType === 'video') {
                    await processVideoFaces({itemId: nextFace.itemId, fileUuid: nextFace.fileUuid, ext: nextFace.ext, userId: nextFace.userId});
                } else {
                    await processPhotoFaces({itemId: nextFace.itemId, fileUuid: nextFace.fileUuid, ext: nextFace.ext, userId: nextFace.userId});
                }
            }
        }
    } catch (err) {
        console.error(`Worker drain error`, err);
    }
    finally {
        running = false;
    }
}

const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

await client.query('LISTEN work_pending');
client.on('notification', () => { void drain() });
client.on('error', (err) => {
    console.error('Worker error:', err);
    process.exit(1);
});

setInterval(() => void drain(), 3600000);

void drain();