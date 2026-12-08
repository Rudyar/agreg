import { describe, expect, it } from 'vitest';
import {
  positionUpdate,
  reachesEnd,
  watchedUpdate,
  withProgress
} from '../../../../src/progress/domain/progress';

describe('reachesEnd', () => {
  it('counts the last 10 % of a long video', () => {
    expect(reachesEnd(5399, 6000)).toBe(false);
    expect(reachesEnd(5400, 6000)).toBe(true);
  });

  it('counts the last 30 seconds of a short video', () => {
    expect(reachesEnd(150, 200)).toBe(false);
    expect(reachesEnd(170, 200)).toBe(true);
  });

  it('never ends a video of unknown length', () => {
    expect(reachesEnd(10_000, 0)).toBe(false);
  });
});

describe('positionUpdate', () => {
  it('keeps whole seconds and marks watched near the end', () => {
    expect(positionUpdate(61.8, 600)).toEqual({
      positionSeconds: 61,
      markWatched: false
    });
    expect(positionUpdate(590.2, 600)).toEqual({
      positionSeconds: 590,
      markWatched: true
    });
  });

  it('caps the position at the duration', () => {
    expect(positionUpdate(700, 600).positionSeconds).toBe(600);
  });
});

describe('watchedUpdate', () => {
  it('rewinds when marked unwatched, keeps the position otherwise', () => {
    expect(watchedUpdate(false)).toEqual({
      watched: false,
      positionSeconds: 0
    });
    expect(watchedUpdate(true)).toEqual({ watched: true });
  });
});

describe('withProgress', () => {
  const progress = new Map([
    [
      'youtube#a',
      {
        itemId: 'youtube#a',
        positionSeconds: 42,
        watched: true,
        updatedAt: '2026-12-07T10:00:00.000Z'
      }
    ]
  ]);

  it('adds the progress of an opened item only', () => {
    expect(withProgress({ id: 'youtube#a' }, progress)).toEqual({
      id: 'youtube#a',
      progress: {
        positionSeconds: 42,
        watched: true,
        updatedAt: '2026-12-07T10:00:00.000Z'
      }
    });
    expect(withProgress({ id: 'youtube#b' }, progress)).toEqual({
      id: 'youtube#b'
    });
  });
});
