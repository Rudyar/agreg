// From what YouTube answered to the collection rows to write. Pure.
import type { StoredCollection } from '../../../library/domain/collection';
import type { Playlist } from '../../domain/playlist';

/** A playlist and every entry YouTube listed, all pages read. */
export type PlaylistContent = {
  playlist: Playlist;
  /** In playlist order. A video can appear twice. */
  videoIds: string[];
  /** Entries YouTube already marks as private or deleted. */
  hidden: number;
};

export const collectionIdOfPlaylist = (playlistId: string) =>
  `youtube#${playlistId}`;

/**
 * One row per playlist, in YouTube's order. A video is kept when its Item
 * exists (`available`: known before, or found by videos.list now); the
 * others count as unavailable. A video listed twice is kept once.
 */
export function toStoredCollections(
  contents: readonly PlaylistContent[],
  available: ReadonlySet<string>,
  syncedAt: string
): StoredCollection[] {
  return contents.map(({ playlist, videoIds, hidden }, position) => {
    const itemIds: string[] = [];
    const seen = new Set<string>();
    let missing = 0;
    for (const videoId of videoIds) {
      if (seen.has(videoId)) continue;
      seen.add(videoId);
      if (available.has(videoId)) itemIds.push(`youtube#${videoId}`);
      else missing++;
    }
    return {
      collectionId: collectionIdOfPlaylist(playlist.id),
      source: 'youtube',
      title: playlist.title,
      ...(playlist.thumbnailUrl ? { thumbnailUrl: playlist.thumbnailUrl } : {}),
      privacy: playlist.privacy,
      position,
      itemIds,
      unavailableCount: hidden + missing,
      syncedAt
    };
  });
}

/** Stored collections YouTube no longer lists: deleted on YouTube. */
export function vanishedCollections(
  storedIds: readonly string[],
  current: readonly StoredCollection[]
): string[] {
  const kept = new Set(current.map(collection => collection.collectionId));
  return storedIds.filter(id => id.startsWith('youtube#') && !kept.has(id));
}

/** Every distinct video id, the order kept. */
export function distinctVideoIds(
  contents: readonly PlaylistContent[]
): string[] {
  return [...new Set(contents.flatMap(content => content.videoIds))];
}
