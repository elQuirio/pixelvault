import { ORIGINAL_DIR } from "../config.js";
import { rm, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { extractFrames, getBatchEmbedding } from "../utility.js";
import { db } from "../db.js";
import { items, videoFrames } from "../schema.js";
import { eq } from "drizzle-orm";


export async function processVideo({itemId, fileUuid, ext}: {itemId: number, fileUuid: string, ext: string}): Promise<void> {
    const tmpDir = await mkdtemp(join(tmpdir(), 'pv-frames-'));

    try {
        const videoPath = join(ORIGINAL_DIR, `${fileUuid}.${ext}`);
        const frames = await extractFrames({videoPath, outDir: tmpDir});
        const rows: { itemId: number, frameTime: number, frameVector: number[] }[] = [];
        for (let i = 0; i < frames.length; i += 32) {
            const batch = frames.slice(i, i + 32);
            const emb = await getBatchEmbedding({paths: batch.map((b) => b.path)});

            if (!emb || emb.length !== batch.length) throw new Error('Error embedding frames batch');

            batch.forEach((f, j) => rows.push({itemId, frameTime: f.time, frameVector: emb[j]}))
        }
        await db.transaction(async (tx) => {
            await tx.delete(videoFrames).where(eq(videoFrames.itemId, itemId));
            if (rows.length > 0) await tx.insert(videoFrames).values(rows);
            await tx.update(items).set({embeddingStatus: 'done'}).where(eq(items.id, itemId));
        })
        
    } catch (err) {
        await db.update(items).set({embeddingStatus: 'failed'}).where(eq(items.id, itemId));
        console.error(`Error processing item ${itemId}:`, err);
    }
    finally {
        await rm(tmpDir, { recursive: true, force: true });
    }
}
