import { describe, expect, it } from 'vitest';
import { planVideoBatch } from '../../../../../src/youtube/videos/domain/fan-out-plan';

describe('planVideoBatch', () => {
  const fresh = { itemId: 'youtube#new', fanOutDone: false };
  const done = { itemId: 'youtube#old', fanOutDone: true };

  it('fans a video out to every follower until it is marked done', () => {
    expect(planVideoBatch([fresh])).toEqual([
      { itemId: 'youtube#new', toFollowers: true, extraUserIds: [] }
    ]);
  });

  it('adds the backfill user to a fan-out', () => {
    expect(planVideoBatch([fresh], 'u1')).toEqual([
      { itemId: 'youtube#new', toFollowers: true, extraUserIds: ['u1'] }
    ]);
  });

  it('gives an already fanned-out video to the backfill user only', () => {
    expect(planVideoBatch([done], 'u1')).toEqual([
      { itemId: 'youtube#old', toFollowers: false, extraUserIds: ['u1'] }
    ]);
  });

  it('does nothing for a fanned-out video without backfill', () => {
    expect(planVideoBatch([done])).toEqual([]);
  });
});
