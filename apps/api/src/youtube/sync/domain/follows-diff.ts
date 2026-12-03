import type { Creator } from '../../domain/creator';
import type { StoredFollow } from '../../domain/follow';

/**
 * What the sync must do. Pure, so it is tested without AWS.
 * - added: subscribed on YouTube, not stored yet.
 * - gone: stored, no longer subscribed.
 * - toBackfill: subscribed, and its last uploads were never loaded. Read
 *   from the stored flag, not from `added`: a run that crashed after
 *   writing the follows still backfills them on the retry.
 */
export function diffFollows(
  stored: StoredFollow[],
  current: Pick<Creator, 'channelId'>[]
): { added: string[]; gone: string[]; toBackfill: string[] } {
  const storedById = new Map(stored.map(follow => [follow.channelId, follow]));
  const currentIds = new Set(current.map(creator => creator.channelId));
  return {
    added: [...currentIds].filter(channelId => !storedById.has(channelId)),
    gone: stored
      .map(follow => follow.channelId)
      .filter(channelId => !currentIds.has(channelId)),
    toBackfill: [...currentIds].filter(
      channelId => !storedById.get(channelId)?.backfilled
    )
  };
}
