import { ORIGINAL_DIR, THUMBNAIL_DIR } from "../config.js";
import { join } from "node:path";
import { getFacesEmbedding, safeUnlink } from "../utility.js";
import { db } from "../db.js";
import { items, faces } from "../schema.js";
import { eq } from "drizzle-orm";
import sharp from "sharp";

export async function processPhotoFaces({itemId, fileUuid, ext}: {itemId: number, fileUuid: string, ext: string}): Promise<void> {
    try {
        const photoPath = join(ORIGINAL_DIR, `${fileUuid}.${ext}`);

        const embedding = await getFacesEmbedding({paths: [photoPath]});
        if (!embedding) throw new Error('Error embedding photo');

        const rows = embedding[0].map((f) => ({ itemId, bbox: f.bbox, detScore: f.detScore, faceEmbedding: f.embedding, kps: f.kps}));

        await saveFaces({itemId, fileUuid, rows, photoPath});

    } catch (err) {
        console.error(`Error processing faces for item ${itemId}:`, err);
        await db.update(items).set({faceStatus: 'failed'}).where(eq(items.id, itemId));
    }
}


async function saveFaces({itemId, fileUuid, rows, photoPath}: {itemId: number, fileUuid: string, rows: typeof faces.$inferInsert[], photoPath: string}) {
    const {insertIds, deletedIds} = await db.transaction(async (tx) => {
        const deletedIds = await tx.delete(faces).where(eq(faces.itemId, itemId)).returning({faceUuid: faces.faceUuid});
        const insertIds = (rows.length > 0) ? await tx.insert(faces).values(rows).returning({faceUuid: faces.faceUuid}) : [];
        return {insertIds, deletedIds};
    })

    for (const deletedId of deletedIds) {
        await safeUnlink(join(THUMBNAIL_DIR, `${fileUuid}_${deletedId.faceUuid}.webp`));
    }

    // rotate picture and return photo info
    const { data, info } = await sharp(photoPath).rotate().toBuffer({ resolveWithObject: true });

    for (let i = 0; i < insertIds.length; i++) {
        const [x1, y1, x2, y2] = rows[i].bbox;
        const left = Math.max(0, Math.round(x1));
        const top = Math.max(0, Math.round(y1));
        const width = Math.min(info.width, Math.round(x2)) - left;
        const height = Math.min(info.height, Math.round(y2)) - top;

        if (width <= 0 || height <= 0) continue;

        await sharp(data).extract({ left, top, width, height })
            .resize(160, 160, { fit: 'cover' })
            .webp({ quality: 80 })
            .toFile(join(THUMBNAIL_DIR, `${fileUuid}_${insertIds[i].faceUuid}.webp`));
    }

    await db.update(items).set({faceStatus: 'done'}).where(eq(items.id, itemId));
}
