import { describe, expect, it } from 'vitest';
import {
  collectionIdOf,
  toCollection
} from '../../../../src/library/domain/collection';

describe('collectionIdOf', () => {
  it('builds the id from the URL parts', () => {
    expect(collectionIdOf('youtube', 'PLab_12-3')).toBe('youtube#PLab_12-3');
  });

  it('refuses an unknown source or an odd id', () => {
    expect(collectionIdOf('spotify', 'PL1')).toBeNull();
    expect(collectionIdOf('youtube', undefined)).toBeNull();
    expect(collectionIdOf('youtube', 'PL#1')).toBeNull();
    expect(collectionIdOf('youtube', 'x'.repeat(65))).toBeNull();
  });
});

describe('toCollection', () => {
  it('returns what the browser needs, not the row internals', () => {
    expect(
      toCollection({
        collectionId: 'youtube#PL1',
        source: 'youtube',
        title: 'Learn',
        privacy: 'unlisted',
        position: 3,
        itemCount: 12,
        unavailableCount: 1,
        syncedAt: '2026-12-07T10:00:00.000Z'
      })
    ).toEqual({
      id: 'youtube#PL1',
      source: 'youtube',
      title: 'Learn',
      privacy: 'unlisted',
      itemCount: 12,
      unavailableCount: 1
    });
  });
});
