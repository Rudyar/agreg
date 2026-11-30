import type { FeedResponse } from '@agreg/shared';
import { apiFetch } from './client';

export function getFeed(
  cursor: string | null,
  signal?: AbortSignal
): Promise<FeedResponse> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return apiFetch<FeedResponse>(`/feed${query}`, signal ? { signal } : {});
}
