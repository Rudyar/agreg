import type {
  CollectionItemsResponse,
  CollectionsResponse,
  SyncRunResponse
} from '@agreg/shared';
import { apiFetch } from './client';

/** The user's collections and the state of the last refresh. */
export function getCollections(
  signal?: AbortSignal
): Promise<CollectionsResponse> {
  return apiFetch<CollectionsResponse>(
    '/library/collections',
    signal ? { signal } : {}
  );
}

/** One page of a collection, named by its source and external id. */
export function getCollectionItems(
  source: string,
  externalId: string,
  cursor: string | null,
  signal?: AbortSignal
): Promise<CollectionItemsResponse> {
  const path = `/library/collections/${encodeURIComponent(source)}/${encodeURIComponent(externalId)}/items`;
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return apiFetch<CollectionItemsResponse>(
    `${path}${query}`,
    signal ? { signal } : {}
  );
}

/** Queues a refresh of the playlists. Answers the running one if any. */
export function requestRefresh(): Promise<SyncRunResponse> {
  return apiFetch<SyncRunResponse>('/library/refresh', { method: 'POST' });
}
