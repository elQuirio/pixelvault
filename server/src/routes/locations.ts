import type { FastifyPluginCallback } from 'fastify';
import { db } from "../db.js";
import { items } from "../schema.js";
import { eq, and, isNull, isNotNull, inArray } from "drizzle-orm";


export const locationsRoutes: FastifyPluginCallback = (app, _opts, done) => {
    app.get("/locations", {preHandler: [app.authenticate]},  async (req, _reply) => {
        const userId = req.user.id;

        const locationsInfo = await db.select({itemUuid: items.fileUuid, latitude: items.latitude, longitude: items.longitude, itemType: items.itemType}).from(items).where(and(isNull(items.deletedAt), eq(items.userId, userId), inArray(items.itemType, ['video','image']), isNotNull(items.latitude)));

        return {data: { locations: locationsInfo.map((l) => ({id: l.itemUuid, latitude: l.latitude, longitude: l.longitude, itemType: l.itemType, thumbnail: `/items/${l.itemUuid}/thumbnail` })) }};
    });

    done();
}