// A Collection is a list the user made on a source (a YouTube playlist
// today). One row per collection: the ordered item ids live on the row, so a
// refresh replaces the whole list in one write, reorders and removals
// included.
import type { Collection, CollectionPrivacy } from '@agreg/shared';

export type StoredCollection = {
  /** 'youtube#<playlistId>' */
  collectionId: string;
  source: 'youtube';
  title: string;
  thumbnailUrl?: string;
  privacy: CollectionPrivacy;
  /** Order on the source: the collections are listed by it. */
  position: number;
  /** 'youtube#<videoId>', in the source's order, each once. */
  itemIds: string[];
  unavailableCount: number;
  syncedAt: string;
};

/** The row without its item ids: what the collections list reads. */
export type CollectionSummary = Omit<StoredCollection, 'itemIds'> & {
  itemCount: number;
};

/** What the API returns for one collection. Pure. */
export function toCollection(collection: CollectionSummary): Collection {
  return {
    id: collection.collectionId,
    source: collection.source,
    title: collection.title,
    ...(collection.thumbnailUrl
      ? { thumbnailUrl: collection.thumbnailUrl }
      : {}),
    privacy: collection.privacy,
    itemCount: collection.itemCount,
    unavailableCount: collection.unavailableCount
  };
}

/** The ids the source and the URL may use: letters, digits, - and _. */
const EXTERNAL_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * The collectionId behind a URL's {source}/{externalId}, or null when it
 * cannot be one (then the answer is 404, never a DynamoDB read). Pure.
 */
export function collectionIdOf(
  source: string | undefined,
  externalId: string | undefined
): string | null {
  if (source !== 'youtube' || !externalId || !EXTERNAL_ID.test(externalId)) {
    return null;
  }
  return `${source}#${externalId}`;
}
