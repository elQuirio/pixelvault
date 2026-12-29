import { cosineDistance, eq, and, isNotNull, isNull, asc, gte } from "drizzle-orm";
import { db } from "../db.js";
import { faces, items, persons } from "../schema.js";

const MIN_DET_SCORE = 0.7;
const FACE_THRESHOLD = 0.5;

async function findNearestPerson({userId, embedding}: {userId: number, embedding: number[]}) {

    const [person] = await db.select({personId: faces.personId, distance: cosineDistance(faces.faceEmbedding, embedding).mapWith(Number)})
                .from(faces).innerJoin(items, eq(items.id, faces.itemId))
                .where(and(eq(items.userId, userId), isNull(items.deletedAt), isNotNull(faces.personId) ))
                .orderBy(asc(cosineDistance(faces.faceEmbedding, embedding)))
                .limit(1);

    return person;
}


async function assignPerson({faceId, userId, embedding}: {faceId: number, userId: number, embedding: number[]}) {
    const nearest = await findNearestPerson({userId, embedding});
    
    if (nearest && nearest.personId !== null && nearest.distance < FACE_THRESHOLD) {
        await db.update(faces).set({personId: nearest.personId}).where(eq(faces.id, faceId));
        return;
    }
    
    await db.transaction(async (tx) => {
        const [newPerson] = await tx.insert(persons).values({userId}).returning({id: persons.id});
        await tx.update(faces).set({personId: newPerson.id}).where(eq(faces.id, faceId));
    });
}



export async function clusterFaces({itemId, userId}: {itemId: number, userId: number}) {
    
    const faceList = await db.select({faceId: faces.id, faceEmbedding: faces.faceEmbedding})
                .from(faces).innerJoin(items, eq(items.id, faces.itemId))
                .where(and(eq(items.id, itemId), eq(items.userId, userId), isNull(items.deletedAt), isNull(faces.personId), gte(faces.detScore, MIN_DET_SCORE), eq(faces.excluded, false)));

    for (const face of faceList) {
        await assignPerson({faceId: face.faceId, userId, embedding: face.faceEmbedding});
    }
}
