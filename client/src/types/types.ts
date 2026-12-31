
export type UploadedFile = {
  id: string;
  originalName: string;
  size: number;
  url: string;
};

export type SkippedFile = {
  itemType: string;
  originalName: string;
}

export type UploadResponse = {
  data: {
    uploaded: UploadedFile[];
    skipped: SkippedFile[];
  };
};

export type Item = {
  id: string;
  url: string;
  thumbnail: string | null;
  originalName: string | null;
  visibleName: string;
  size: number;
  itemType: ItemType;
  createdAt: string;
  metadata: Record<string, unknown | null>;
  embeddingStatus: 'pending' | 'done' | 'failed' | null;
  matchTime?: number | null;
  childCount: number;
  folderCount: number;
  parentName?: string | null;
  lastViewedAt: string | null;
  viewCount: number;
  itemTagIds?: string[];
};

export type ItemsResponse = {
  data: {
    items: Item[];
  };
};

export type ItemResponse = {
  data: {
    item: {
      id: string, 
      itemType: ItemType, 
      visibleName: string, 
      createdAt: string 
    };
  }
}

export type DuplicatesResponse = {
  data: {
    groups: {
      hash: string, 
      items: Item[]
    }[]
  }
}

export type DuplicateGroup = {
  hash: string,
  items: Item[]
}


export type SemanticSearchResponse = {
  data: {
    items: Item[]
  }
}

export type ItemType = 'folder' | 'image' | 'video' | 'file';

export type Result<T, E> = | { ok: true, data: T } | { ok: false, error: E };


export type StorageDetails = {
  totalSize: number;
  binSize: number;
  itemTypeSize: { itemType: ItemType; itemTypeSize: number, itemTypeCount: number }[];
  topTenItems: Item[];
  topFiveFolders: { id: string; name: string; size: number }[];
  duplicateSize: number;
};

export type Tag = {
  tagId: string,
  tagName: string,
  itemCount?: number,
}

export type Person = {
  id: string;
  name: string | null;
  itemCount: number;
  thumbnail: string;
};

export type PersonSuggestion = { 
  id: string;
  name: string;
  hidden: boolean;
  thumbnail?: string;
}

export type MapLocation = {
  id: string,
  latitude: number,
  longitude: number,
  itemType: ItemType,
  thumbnail: string 
}
