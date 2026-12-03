import { describe, expect, it } from 'vitest';
import { diffFollows } from '../../../../../src/youtube/sync/domain/follows-diff';

const subs = (...ids: string[]) => ids.map(channelId => ({ channelId }));
const loaded = (...ids: string[]) =>
  ids.map(channelId => ({ channelId, backfilled: true }));

describe('diffFollows', () => {
  it('finds new and removed channels, and backfills only the new ones', () => {
    expect(diffFollows(loaded('a', 'b', 'c'), subs('a', 'c', 'd'))).toEqual({
      added: ['d'],
      gone: ['b'],
      toBackfill: ['d']
    });
  });

  it('adds and backfills everything on a first sync', () => {
    expect(diffFollows([], subs('a', 'b'))).toEqual({
      added: ['a', 'b'],
      gone: [],
      toBackfill: ['a', 'b']
    });
  });

  it('still backfills follows written by a run that crashed', () => {
    const stored = [
      { channelId: 'a', backfilled: false },
      { channelId: 'b', backfilled: true }
    ];
    expect(diffFollows(stored, subs('a', 'b'))).toEqual({
      added: [],
      gone: [],
      toBackfill: ['a']
    });
  });

  it('keeps the shared channels loaded when switching accounts', () => {
    expect(diffFollows(loaded('a', 'b'), subs('b', 'c'))).toEqual({
      added: ['c'],
      gone: ['a'],
      toBackfill: ['c']
    });
  });
});
