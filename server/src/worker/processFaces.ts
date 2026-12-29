import { ORIGINAL_DIR, THUMBNAIL_DIR } from "../config.js";
import { join } from "node:path";
import { getFacesEmbedding, safeUnlink, extractFrames } from "../utility.js";
import { db } from "../db.js";
import { items, faces } from "../schema.js";
import { eq } from "drizzle-orm";
import { rm, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { clusterFaces } from "./clusterFaces.js";
import sharp from "sharp";

export async function processPhotoFaces({itemId, fileUuid, ext, userId}: {itemId: number, fileUuid: string, ext: string, userId: number}): Promise<void> {
    try {
        const photoPath = join(ORIGINAL_DIR, `${fileUuid}.${ext}`);

        const embedding = await getFacesEmbedding({paths: [photoPath]});
        if (!embedding) throw new Error('Error embedding photo');

        const rows = embedding[0].map((f) => ({ itemId, bbox: f.bbox, detScore: f.detScore, faceEmbedding: f.embedding, kps: f.kps}));

        await saveFaces({itemId, fileUuid, rows, sourcePaths: rows.map(() => photoPath), userId});

    } catch (err) {
        console.error(`Error processing faces for item ${itemId}:`, err);
        await db.update(items).set({faceStatus: 'failed'}).where(eq(items.id, itemId));
    }
}

export async function processVideoFaces({itemId, fileUuid, ext, userId}: {itemId: number, fileUuid: string, ext: string, userId: number}): Promise<void> {
    const tmpDir = await mkdtemp(join(tmpdir(), 'pv-faces-'));

    try {
        const videoPath = join(ORIGINAL_DIR, `${fileUuid}.${ext}`);
        const frames = await extractFrames({videoPath, outDir: tmpDir, width: 1280});

        const rows: typeof faces.$inferInsert[] = [];
        const sourcePaths: string[] = [];

        for (let i = 0; i < frames.length; i += 32) {
            const batch = frames.slice(i, i + 32);

            const emb = await getFacesEmbedding({paths: batch.map((b) => b.path)});
            if (!emb || emb.length !== batch.length) throw new Error('Error embedding faces batch');

            batch.forEach((frame, j) => {
                for (const face of emb[j]) {
                    rows.push({ itemId, frameTime: frame.time, bbox: face.bbox, kps: face.kps, detScore: face.detScore, faceEmbedding: face.embedding });
                    sourcePaths.push(frame.path);
                }
            }) 
        }

        await saveFaces({itemId, fileUuid, rows, sourcePaths, userId});

    } catch (err) {
        console.error(`Error processing faces for item ${itemId}:`, err);
        await db.update(items).set({faceStatus: 'failed'}).where(eq(items.id, itemId));
    } finally {
        await rm(tmpDir, { recursive: true, force: true });
    }
}


async function saveFaces({itemId, fileUuid, rows, sourcePaths, userId}: {itemId: number, fileUuid: string, rows: typeof faces.$inferInsert[], sourcePaths: string[], userId: number}) {
    const {insertIds, deletedIds} = await db.transaction(async (tx) => {
        const deletedIds = await tx.delete(faces).where(eq(faces.itemId, itemId)).returning({faceUuid: faces.faceUuid});
        const insertIds = (rows.length > 0) ? await tx.insert(faces).values(rows).returning({faceUuid: faces.faceUuid}) : [];
        return {insertIds, deletedIds};
    })

    for (const deletedId of deletedIds) {
        await safeUnlink(join(THUMBNAIL_DIR, `${fileUuid}_${deletedId.faceUuid}.webp`));
    }

    for (let i = 0; i < insertIds.length; i++) {
        try {
            // rotate picture and return photo info
            const { data, info } = await sharp(sourcePaths[i]).rotate().toBuffer({ resolveWithObject: true });

            const [x1, y1, x2, y2] = rows[i].bbox;
            const cx = (x1 + x2) / 2;
            const cy = (y1 + y2) / 2;
            const side = Math.max(x2 - x1, y2 - y1) * 1.6;
            const left = Math.max(0, Math.round(cx - side / 2));
            const top = Math.max(0, Math.round(cy - side / 2));
            const width = Math.min(info.width - left, Math.round(side));
            const height = Math.min(info.height - top, Math.round(side));

            if (width <= 0 || height <= 0) continue;

            await sharp(data).extract({ left, top, width, height })
                .resize(160, 160, { fit: 'cover' })
                .webp({ quality: 80 })
                .toFile(join(THUMBNAIL_DIR, `${fileUuid}_${insertIds[i].faceUuid}.webp`));
        } catch (err) {
            console.error(`Face thumbnail failed for item ${itemId}, face ${insertIds[i].faceUuid}`, err);
        }
    }

    await clusterFaces({itemId, userId});

    await db.update(items).set({faceStatus: 'done'}).where(eq(items.id, itemId));
}
