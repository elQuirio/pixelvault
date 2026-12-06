import "../config.js";
import { db } from "../db.js";
import { eq, asc, and, isNull } from "drizzle-orm";
import { items } from "../schema.js";
import { processVideo } from "./processVideo.js";
import { Client } from "pg";

async function nextPendingVideo() {
    const [nextVideo] = await db.select({itemId: items.id, fileUuid: items.fileUuid, ext: items.ext}).from(items)
        .where(and(eq(items.embeddingStatus, 'pending'), eq(items.itemType, 'video'), isNull(items.deletedAt) ))
        .orderBy(asc(items.createdAt))
        .limit(1);

    return nextVideo;
}

let running = false;

async function drain() {
    if (running) return;
    running = true;

    try {
        let next = await nextPendingVideo();

        while (next) {
            if (!next.ext) {
                await db.update(items).set({embeddingStatus: 'failed'}).where(eq(items.id, next.itemId));
            } else {
                await processVideo({itemId: next.itemId, fileUuid: next.fileUuid, ext: next.ext});
            }
            next = await nextPendingVideo();
        }

    } catch (err) {
        console.error(`Error processing video:`, err);
    }
    finally {
        running = false;
    }
}

const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

await client.query('LISTEN video_pending');
client.on('notification', () => { void drain() });
client.on('error', (err) => {
    console.error('Worker error:', err);
    process.exit(1);
});

setInterval(() => void drain(), 3600000);

void drain();