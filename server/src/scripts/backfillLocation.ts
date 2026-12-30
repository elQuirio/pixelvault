import "dotenv/config";
import { db } from "../db.js";
import { items } from "../schema.js";
import { eq, asc, and, isNull, gt, inArray } from "drizzle-orm";
import { extractLocation } from "../helpers/location.js";


async function backfillLocation() {
    let lastId:number = 0;
    let count = 0;
    let loop = 0;
    let skipped = 0;

    const itemsToUpdate = await db.$count(items, and(isNull(items.latitude), inArray(items.itemType, ['image', 'video'])));
    const totalLoops = Math.ceil(itemsToUpdate/100)

    while (true) {
        loop ++;
        count = 0;
        const batch = await db.select({ id: items.id, fileUuid: items.fileUuid, ext: items.ext, metadata: items.metadata, itemType: items.itemType }).from(items).where(and(isNull(items.latitude), gt(items.id, lastId), inArray(items.itemType, ['image','video']))).orderBy(asc(items.id)).limit(100);
        if (batch.length === 0) break;

        for (const item of batch) {
            count++;
            
            const locationInfo = extractLocation(item.metadata, item.itemType);

            if (locationInfo.latitude === null) {
                skipped++;
                continue;
            }

            await db.update(items).set({latitude: locationInfo.latitude, longitude: locationInfo.longitude}).where(eq(items.id, item.id));
            console.log(`batch: ${loop}/${totalLoops} - Item: ${count}/${batch.length} - Updated: ${item.fileUuid}.${item.ext}`);
        }
        lastId = batch[batch.length-1].id;
    }

    console.log(`${itemsToUpdate-skipped} items updated - ${skipped} items without location`);
}

await backfillLocation();
await db.$client.end();