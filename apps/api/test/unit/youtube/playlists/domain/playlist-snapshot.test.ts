import { describe, expect, it } from 'vitest';
import {
  distinctVideoIds,
  toStoredCollections,
  vanishedCollections,
  type PlaylistContent
} from '../../../../../src/youtube/playlists/domain/playlist-snapshot';

const NOW = '2026-12-07T10:00:00.000Z';

const content = (
  id: string,
  videoIds: string[],
  hidden = 0
): PlaylistContent => ({
  playlist: { id, title: `Title ${id}`, privacy: 'private' },
  videoIds,
  hidden
});

describe('toStoredCollections', () => {
  it('keeps the playlist order and the video order', () => {
    const rows = toStoredCollections(
      [content('PL1', ['b', 'a']), content('PL2', ['c'])],
      new Set(['a', 'b', 'c']),
      NOW
    );
    expect(rows.map(row => [row.collectionId, row.position])).toEqual([
      ['youtube#PL1', 0],
      ['youtube#PL2', 1]
    ]);
    expect(rows[0]?.itemIds).toEqual(['youtube#b', 'youtube#a']);
    expect(rows[0]).toMatchObject({
      source: 'youtube',
      title: 'Title PL1',
      privacy: 'private',
      unavailableCount: 0,
      syncedAt: NOW
    });
    expect(rows[0]).not.toHaveProperty('thumbnailUrl');
  });

  it('counts hidden entries and videos YouTube no longer knows', () => {
    const [row] = toStoredCollections(
      [content('PL1', ['a', 'gone'], 2)],
      new Set(['a']),
      NOW
    );
    expect(row?.itemIds).toEqual(['youtube#a']);
    expect(row?.unavailableCount).toBe(3);
  });

  it('keeps a video listed twice once', () => {
    const [row] = toStoredCollections(
      [content('PL1', ['a', 'b', 'a'])],
      new Set(['a', 'b']),
      NOW
    );
    expect(row?.itemIds).toEqual(['youtube#a', 'youtube#b']);
    expect(row?.unavailableCount).toBe(0);
  });

  it('keeps an empty playlist', () => {
    const [row] = toStoredCollections([content('PL1', [])], new Set(), NOW);
    expect(row?.itemIds).toEqual([]);
  });
});

describe('vanishedCollections', () => {
  it('returns the stored YouTube collections not listed anymore', () => {
    const current = toStoredCollections([content('PL1', [])], new Set(), NOW);
    expect(
      vanishedCollections(['youtube#PL1', 'youtube#PL2', 'spotify#x'], current)
    ).toEqual(['youtube#PL2']);
  });
});

describe('distinctVideoIds', () => {
  it('lists each video once, first seen first', () => {
    expect(
      distinctVideoIds([content('PL1', ['a', 'b']), content('PL2', ['b', 'c'])])
    ).toEqual(['a', 'b', 'c']);
  });
});
