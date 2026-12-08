import type { ItemProgress, SaveProgressRequest } from '@agreg/shared';
import { parseId } from '@/sources';
import { apiFetch } from './client';

/**
 * Saves where the player is, or the watched toggle. keepalive: the last
 * report is sent while the player closes, sometimes with the page.
 */
export function saveProgress(
  itemId: string,
  body: SaveProgressRequest
): Promise<ItemProgress> {
  const parsed = parseId(itemId);
  if (!parsed) return Promise.reject(new Error('Unknown item.'));
  const path = `/progress/${encodeURIComponent(parsed.source)}/${encodeURIComponent(parsed.externalId)}`;
  return apiFetch<ItemProgress>(path, { method: 'PUT', body, keepalive: true });
}
