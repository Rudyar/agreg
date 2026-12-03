import type { StoredCreator } from '../../domain/creator';

/**
 * Channels whose latest uploads must be read now: the follows to
 * backfill, and the channels not checked for `recheckMinutes`. The delay
 * is per channel, for every user at once. Pure.
 */
export function selectCreatorsToCheck(
  creators: Pick<StoredCreator, 'channelId' | 'lastCheckedAt'>[],
  toBackfill: ReadonlySet<string>,
  now: Date,
  recheckMinutes: number
): string[] {
  const threshold = now.getTime() - recheckMinutes * 60_000;
  return creators
    .filter(
      creator =>
        toBackfill.has(creator.channelId) ||
        !creator.lastCheckedAt ||
        Date.parse(creator.lastCheckedAt) <= threshold
    )
    .map(creator => creator.channelId);
}
