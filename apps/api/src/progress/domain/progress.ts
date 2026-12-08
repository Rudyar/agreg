// Watch progress: where the user stopped in one item, and whether they
// watched it. One row per user and item, written only by the player and the
// watched toggle, never by a sync.
import type { ItemProgress } from '@agreg/shared';

export type Progress = {
  /** 'youtube#<videoId>' */
  itemId: string;
  positionSeconds: number;
  watched: boolean;
  updatedAt: string;
};

/**
 * Close enough to the end to count as watched: the last 10 % or the last
 * 30 seconds, whichever starts first, so end screens and credits count.
 * A live stream or an unknown duration (0) is never watched by position.
 */
export const WATCHED_RATIO = 0.9;
export const WATCHED_TAIL_SECONDS = 30;

export function reachesEnd(
  positionSeconds: number,
  durationSeconds: number
): boolean {
  if (durationSeconds <= 0) return false;
  return (
    positionSeconds >= durationSeconds * WATCHED_RATIO ||
    durationSeconds - positionSeconds <= WATCHED_TAIL_SECONDS
  );
}

/** What a position report writes. Never sets watched back to false. Pure. */
export function positionUpdate(
  positionSeconds: number,
  durationSeconds: number
): { positionSeconds: number; markWatched: boolean } {
  const position =
    durationSeconds > 0
      ? Math.min(Math.floor(positionSeconds), durationSeconds)
      : Math.floor(positionSeconds);
  return {
    positionSeconds: position,
    markWatched: reachesEnd(position, durationSeconds)
  };
}

/**
 * What the manual toggle writes. Unwatched also rewinds to the start: the
 * user wants to see it again, not resume at the credits. Pure.
 */
export function watchedUpdate(watched: boolean): {
  watched: boolean;
  positionSeconds?: number;
} {
  return watched ? { watched } : { watched, positionSeconds: 0 };
}

/** What the API returns for one item's progress. Pure. */
export function toItemProgress(progress: Progress): ItemProgress {
  return {
    positionSeconds: progress.positionSeconds,
    watched: progress.watched,
    updatedAt: progress.updatedAt
  };
}

/**
 * The same item with its progress, when there is some. Used by every read
 * that returns items (feed, collections). Pure.
 */
export function withProgress<T extends { id: string }>(
  item: T,
  progress: Map<string, Progress>
): T & { progress?: ItemProgress } {
  const found = progress.get(item.id);
  return found ? { ...item, progress: toItemProgress(found) } : item;
}
