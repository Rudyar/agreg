import { useSyncExternalStore } from 'react';
import type { FeedItem, ItemProgress } from '@agreg/shared';
import { newest } from './progress';

/**
 * Progress saved in this tab since the list was loaded, by item id. The
 * feed and the playlists come with the progress of their items; this keeps
 * the cards and the player up to date without reloading them.
 */
const saved = new Map<string, ItemProgress>();
const listeners = new Set<() => void>();

export function rememberProgress(itemId: string, progress: ItemProgress) {
  const current = saved.get(itemId);
  if (current && current.updatedAt > progress.updatedAt) return;
  saved.set(itemId, progress);
  listeners.forEach(listener => {
    listener();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The item's progress: from the list, or newer from this tab. */
export function useItemProgress(
  item: Pick<FeedItem, 'id' | 'progress'> | undefined
): ItemProgress | undefined {
  const local = useSyncExternalStore(subscribe, () =>
    item ? saved.get(item.id) : undefined
  );
  return newest(item?.progress, local);
}
