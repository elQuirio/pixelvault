
export type ItemType = 'folder' | 'image' | 'file' | 'video';

export const ITEM_TYPES = ['folder', 'image', 'file', 'video'] as const;

export type DuplicateItem = {
    id: string;
    url: string;
    thumbnail: string | null;
    originalName: string | null;
    visibleName: string;
    size: number | null;
    itemType: string;
    createdAt: Date | null;
    metadata: unknown;
    childCount: number;
    folderCount: number;
    parentName: string | null;
    embeddingStatus: 'pending' | 'done' | 'failed' | null;
}


export const EMBEDDING_STATUS = ['pending', 'done', 'failed'] as const;


export type Face = {
    bbox: number[],
    kps: number[],
    detScore: number,
    embedding: number[],
}