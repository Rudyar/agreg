// GET /library/collections and GET .../items: the user's collections, and
// one page of a collection's items.
import type {
  CollectionItemsResponse,
  CollectionsResponse
} from '@agreg/shared';
import { toFeedItem } from '../../feed/domain/item';
import { getItems } from '../../feed/infrastructure/items-repository';
import { withProgress } from '../../progress/domain/progress';
import { getProgress } from '../../progress/infrastructure/progress-repository';
import { toCollection } from '../domain/collection';
import { pageOf } from '../domain/cursor';
import { CollectionNotFoundError, InvalidCursorError } from '../domain/errors';
import { toLibrarySyncResponse } from '../domain/library-sync';
import {
  getCollection,
  listCollections
} from '../infrastructure/collections-repository';
import { getLibrarySync } from '../infrastructure/library-sync-repository';

export async function readCollections(
  tableName: string,
  userId: string
): Promise<CollectionsResponse> {
  const [collections, sync] = await Promise.all([
    listCollections(tableName, userId),
    getLibrarySync(tableName, userId)
  ]);
  return {
    items: collections.map(toCollection),
    sync: toLibrarySyncResponse(sync, new Date())
  };
}

export async function readCollectionItems(
  tableName: string,
  userId: string,
  collectionId: string,
  cursor?: string
): Promise<CollectionItemsResponse> {
  const collection = await getCollection(tableName, userId, collectionId);
  if (!collection) throw new CollectionNotFoundError();

  const page = pageOf(collection.itemIds, cursor);
  if (!page) throw new InvalidCursorError();

  const [items, progress] = await Promise.all([
    getItems(tableName, page.ids),
    getProgress(tableName, userId, page.ids)
  ]);
  return {
    collection: toCollection({
      ...collection,
      itemCount: collection.itemIds.length
    }),
    // Keep the collection's order. A missing Item would be a bug: skip it.
    items: page.ids.flatMap(id => {
      const item = items.get(id);
      return item ? [withProgress(toFeedItem(item), progress)] : [];
    }),
    nextCursor: page.nextCursor
  };
}
