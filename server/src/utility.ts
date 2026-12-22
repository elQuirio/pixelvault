import { unlink, readdir } from "node:fs/promises";
import { join } from "node:path";
import ffmpeg from "fluent-ffmpeg";
import ffprobeStatic from 'ffprobe-static';
import ffmpegStatic from 'ffmpeg-static';
import sharp from "sharp";
import { db } from "./db.js";
import { items, faces } from "./schema.js";
import { eq, and, isNull, getTableColumns, isNotNull, desc } from "drizzle-orm";
import { pipeline } from "node:stream/promises";
import { createHash } from "node:crypto"
import { createReadStream } from "node:fs";
import type { Face } from "./types/types.js";


ffmpeg.setFfprobePath(ffprobeStatic.path);
// ffmpeg-static ships an incorrect default export declaration for a CommonJS module
ffmpeg.setFfmpegPath(ffmpegStatic as unknown as string);

export async function safeUnlink(path: string) {
  try {
    await unlink(path);
  } catch (err) {
    const e = err as NodeJS.ErrnoException;
    if (e.code !== "ENOENT") throw err;
  }
}



export function isUuid(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

export async function probeVideo(filepath: string): Promise<ffmpeg.FfprobeData | null> {

  return new Promise((resolve) => {
    ffmpeg.ffprobe(filepath, (err, data) => {
      resolve(err ? null : data); 
    })
  })
}


export async function generateVideoThumbnail(filepath: string, fileUuid: string, thumbnailDir: string): Promise<void> {
  const tempFrame = join(thumbnailDir, `${fileUuid}_frame.png`);

  await new Promise<void>((resolve, reject) => {
    ffmpeg(filepath)
      .on('end', () => resolve())
      .on('error', (err) => reject(err))
      .screenshots({
        timestamps: ['50%'],
        filename: `${fileUuid}_frame.png`,
        folder: thumbnailDir,
      });
  });

  await sharp(tempFrame)
    .resize(200, 200, { fit: 'cover' })
    .webp({ quality: 80 })
    .toFile(join(thumbnailDir, `${fileUuid}.webp`));

  await safeUnlink(tempFrame);
}

export async function extractFrames({videoPath, outDir, width=384}: {videoPath: string, outDir: string, width?: number}): Promise<{ path: string, time: number }[]> {

  const times: number[] = [];
  await new Promise<void>((resolve, reject) => {
    // frame selection:
    // -  always keep the first frame
    // -  keep a frame every 10s at most
    // -  keep every scene change (scene > 0.3).
    ffmpeg(videoPath)
    .on('end', () => resolve())
    .on('error', (err) => reject(err))
    .on('stderr', (line) => {
      const match = line.match(/pts_time:([\d.]+)/);
      if (match) times.push(Number(match[1]));
    })
    .videoFilters(`select='isnan(prev_selected_t) + gte(t-prev_selected_t,10) + gt(scene,0.3)',showinfo,scale='min(${width},iw)':-2`)
    .outputOptions(['-fps_mode vfr', '-q:v 3'])
    .output(join(outDir, 'f_%05d.jpg'))
    .run();
  });
  
  const fileValues = await readdir(outDir);
  const files = fileValues.filter((f) => f.startsWith('f_')).sort();
  if (files.length !== times.length) throw new Error('Error processing frames.');

  const output = files.map((f, i) => ({path: join(outDir, f), time: times[i]}));
  
  return output;
}


export async function collectSubtree({rootId, userId, deletedAt}: {rootId: number, userId: number, deletedAt?: Date | null}): Promise<number[]> {
  const subtreeList = new Set<number>();
  subtreeList.add(rootId);
  const childToInspect : number[] = [rootId];

  while (childToInspect.length !== 0) {
    const inspectedChild = childToInspect.pop();
    if (inspectedChild === undefined) continue;

    const queryConditions = [eq(items.userId, userId), eq(items.parentId, inspectedChild)];
    if (deletedAt) queryConditions.push(eq(items.deletedAt, deletedAt));
    const children = await db.select({id: items.id}).from(items).where(and(...queryConditions));
    children.forEach((c) => {
      if (!subtreeList.has(c.id)) {
        subtreeList.add(c.id);
        childToInspect.push(c.id);
      }
    });
  }
  return [...subtreeList];
};


export async function collectAncestors({destinationId, userId}: { destinationId: number | null, userId: number}) {

  let curr : number | null = destinationId;
  const result : number[] = [];

  while (curr !== null) {
    
    result.push(curr);
    
    const [ancestor] = await db.select({parentId: items.parentId}).from(items).where(and(eq(items.userId, userId), eq(items.id, curr), isNull(items.deletedAt), eq(items.itemType, 'folder')));
    curr = ancestor?.parentId ?? null;
  }
  return result;
};


export async function getFolderSizes({userId}: {userId: number}) {

  const userData = await db.select().from(items).where(and(eq(items.userId, userId), isNull(items.deletedAt)));
  const userFolders = userData.filter((d) => d.itemType === 'folder');

  const folderSize = new Map<number,number>();

  for (const folder of userFolders) {
    const queue = [folder.id];
    while (queue.length>0) {
      const id = queue.pop();
      userData.forEach((d) => {
        if (d.parentId === id) {
          if (d.itemType === 'folder') queue.push(d.id);
          else folderSize.set(folder.id, (folderSize.get(folder.id) ?? 0) + Number(d.size));
        }
      })
    }
  }
  return folderSize;
}

type ToItemDtoParam = Pick<typeof items.$inferSelect, 'fileUuid' | 'originalName' | 'visibleName' | 'size' | 'itemType' | 'createdAt' | 'metadata' | 'viewCount' | 'lastViewedAt' | 'embeddingStatus'> 
      & { childCount?: number; folderCount?: number; parentName?: string | null };

export function toItemDto(row: ToItemDtoParam) {
  return {
          id: row.fileUuid,
          url: `/items/${row.fileUuid}/original`,
          thumbnail: ['image', 'video'].includes(row.itemType) ? `/items/${row.fileUuid}/thumbnail` : null,
          originalName: row.originalName,
          visibleName: row.visibleName,
          size: row.size,
          itemType: row.itemType,
          createdAt: row.createdAt,
          metadata: row.metadata,
          childCount: row.childCount ?? 0,
          folderCount: row.folderCount ?? 0,
          parentName: row.parentName ?? null,
          lastViewedAt: row.lastViewedAt ?? null,
          viewCount: row.viewCount,
          embeddingStatus: row.embeddingStatus ?? null,
        }
}


export async function hashItem(path: string) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);

  return hash.digest('hex');
}


export async function getEmbedding({type, value} : { type: 'image' | 'text', value: string }): Promise<number[] | null> {
  try {
      const resp = await fetch(`${process.env.ML_URL}/embed/${type}`, {
        method: 'POST',
        headers: {"Content-Type": 'application/json'},
        body: JSON.stringify(type === 'image' ? {path: value} : {text: value}),
        signal: AbortSignal.timeout(10000),
      });
    
    if (!resp.ok) throw new Error(`ML service responded ${resp.status}`);

    const respJson = await resp.json() as { "embeddings": number[] };
    return respJson.embeddings;

  } catch (err) {
    console.error(err);
    return null;
  }
}



export async function getBatchEmbedding({paths} : {paths: string[]}): Promise<number[][] | null> {
  try {
      const resp = await fetch(`${process.env.ML_URL}/embed/images`, {
        method: 'POST',
        headers: {"Content-Type": 'application/json'},
        body: JSON.stringify({paths}),
        signal: AbortSignal.timeout(120000),
      });
    
    if (!resp.ok) throw new Error(`ML service responded ${resp.status}`);

    const respJson = await resp.json() as { "embeddings": number[][] };
    return respJson.embeddings;

  } catch (err) {
    console.error(err);
    return null;
  }
}



export async function getFacesEmbedding({paths} : {paths: string[]}): Promise<Face[][] | null> {
  try {
      const resp = await fetch(`${process.env.ML_URL}/embed/faces`, {
        method: 'POST',
        headers: {"Content-Type": 'application/json'},
        body: JSON.stringify({paths}),
        signal: AbortSignal.timeout(600000),
      });
    
    if (!resp.ok) throw new Error(`ML service responded ${resp.status}`);

    const respJson = await resp.json() as { "faces": Face[][] };
    return respJson.faces;

  } catch (err) {
    console.error(err);
    return null;
  }
}


export async function getPersonThumbnails({userId}: {userId: number}): Promise<Map<number, string>> {

  const personThumbnail = await db.selectDistinctOn([faces.personId], {personId: faces.personId, fileUuid: items.fileUuid, faceUuid: faces.faceUuid})
                                .from(faces)
                                .innerJoin(items, eq(items.id, faces.itemId))
                                .where(and(eq(items.userId, userId), isNull(items.deletedAt), isNotNull(faces.personId)))
                                .orderBy(faces.personId, desc(faces.detScore));
    
  const thumbnailMap = new Map<number, string>();

  for (const person of personThumbnail) {
    if (person.personId) thumbnailMap.set(person.personId, `/items/${person.fileUuid}/thumbnail?frameId=${person.faceUuid}`);
  }

  return thumbnailMap;
}


export const { itemVector: _ , ...itemColumns} = getTableColumns(items);