import type { FastifyPluginCallback } from 'fastify';
import { db } from "../db.js";
import { items } from "../schema.js";
import { eq, and, isNull, isNotNull, inArray, between, desc } from "drizzle-orm";
import { itemColumns, toItemDto } from '../utility.js';


export const locationsRoutes: FastifyPluginCallback = (app, _opts, done) => {
    app.get("/locations", {preHandler: [app.authenticate]},  async (req) => {
        const userId = req.user.id;

        const locationsInfo = await db.select({itemUuid: items.fileUuid, latitude: items.latitude, longitude: items.longitude, itemType: items.itemType}).from(items).where(and(isNull(items.deletedAt), eq(items.userId, userId), inArray(items.itemType, ['video','image']), isNotNull(items.latitude)));

        return {data: { locations: locationsInfo.map((l) => ({id: l.itemUuid, latitude: l.latitude, longitude: l.longitude, itemType: l.itemType, thumbnail: `/items/${l.itemUuid}/thumbnail` })) }};
    });

    app.get("/locations/items", {preHandler: [app.authenticate]},  async (req, reply) => {
        const userId = req.user.id;
        const { minLatitude, maxLatitude, minLongitude, maxLongitude } = req.query as Record<string, string | undefined>;
        
        const south = Number(minLatitude);
        const north = Number(maxLatitude);
        const west = Number(minLongitude);
        const east = Number(maxLongitude);

        if (![south, north, west, east].every(Number.isFinite)) {
            return reply.code(400).send({ message: 'Missing or invalid coordinates' });
        }

        const locationsItems = await db.select(itemColumns).from(items).where(and(isNull(items.deletedAt), eq(items.userId, userId), inArray(items.itemType, ['video','image']), between(items.latitude, south, north), between(items.longitude, west, east))).orderBy(desc(items.createdAt));

        return {data: { items: locationsItems.map(toItemDto) }};
    });

    done();
}