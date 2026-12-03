import { describe, expect, it } from 'vitest';
import { selectCreatorsToCheck } from '../../../../../src/youtube/sync/domain/creators-to-check';

describe('selectCreatorsToCheck', () => {
  const now = new Date('2026-12-03T12:00:00.000Z');
  const minutesAgo = (minutes: number) =>
    new Date(now.getTime() - minutes * 60_000).toISOString();

  it('checks never-checked channels, new follows and stale channels', () => {
    const creators = [
      { channelId: 'never' },
      { channelId: 'fresh', lastCheckedAt: minutesAgo(30) },
      { channelId: 'stale', lastCheckedAt: minutesAgo(200) },
      { channelId: 'new-follow', lastCheckedAt: minutesAgo(5) }
    ];
    expect(
      selectCreatorsToCheck(creators, new Set(['new-follow']), now, 180)
    ).toEqual(['never', 'stale', 'new-follow']);
  });

  it('checks a channel exactly at the limit', () => {
    expect(
      selectCreatorsToCheck(
        [{ channelId: 'a', lastCheckedAt: minutesAgo(180) }],
        new Set(),
        now,
        180
      )
    ).toEqual(['a']);
  });
});
