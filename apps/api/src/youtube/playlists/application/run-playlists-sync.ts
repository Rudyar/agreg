// playlists-sync: copy the user's own playlists into their library. Every
// run rewrites every collection from scratch, so running it twice (SQS may
// deliver a message twice) or two at once is harmless.
//
// Videos become Items like in the feed, but are never handed to
// video-details: it would fan them out to their channel's followers, and an
// old video saved to a playlist is not news. fanOutDoneAt stays unset, so if
// the video does reach video-details one day, followers still get it then.
import { chunk, inChunks } from '../../../common/async';
import {
  saveItem,
  getItems
} from '../../../feed/infrastructure/items-repository';
import {
  deleteCollections,
  listCollections,
  putCollections
} from '../../../library/infrastructure/collections-repository';
import {
  finishLibrarySync,
  markLibrarySyncRunning
} from '../../../library/infrastructure/library-sync-repository';
import type { LibrarySyncError } from '../../../library/domain/library-sync';
import { getAccessToken } from '../../connection/application/access-token';
import { getConnection } from '../../connection/infrastructure/connection-repository';
import type { PlaylistsSyncConfig } from '../../config';
import { NotConnectedError, ReconnectRequiredError } from '../../domain/errors';
import type { Playlist } from '../../domain/playlist';
import { GoogleApiError } from '../../infrastructure/google-http';
import {
  listMyPlaylists,
  listPlaylistEntries,
  listVideosAsUser
} from '../../infrastructure/youtube-data-api';
import { toItem } from '../../videos/domain/video-to-item';
import {
  distinctVideoIds,
  toStoredCollections,
  vanishedCollections,
  type PlaylistContent
} from '../domain/playlist-snapshot';

/** playlistItems.list calls in flight at the same time. */
const PARALLEL_PLAYLISTS = 5;

/** Writes sent to DynamoDB at the same time. */
const PARALLEL_WRITES = 10;

/** videos.list accepts 50 ids per call. */
const VIDEOS_PER_CALL = 50;

/**
 * Throws only for errors worth a retry (Google 5xx, timeouts, DynamoDB).
 * Revoked access and quota end the run as failed instead.
 */
export async function runPlaylistsSync(
  config: PlaylistsSyncConfig,
  userId: string
): Promise<void> {
  const table = config.tableName;
  await markLibrarySyncRunning(table, userId);

  try {
    const accessToken = await accessTokenOf(config, userId);
    if (!accessToken) {
      // Disconnected: keep the library as it is, like follows and feed.
      await finishLibrarySync(table, userId);
      console.log('playlists sync skipped: not connected', { userId });
      return;
    }

    const playlists = await readPlaylists(accessToken);
    const contents = await readContents(accessToken, playlists);

    const videoIds = distinctVideoIds(contents);
    const known = await getItems(
      table,
      videoIds.map(id => `youtube#${id}`)
    );
    const unknown = videoIds.filter(id => !known.has(`youtube#${id}`));
    const found = await saveNewItems(table, accessToken, unknown);

    const available = new Set([
      ...[...known.keys()].map(itemId => itemId.slice('youtube#'.length)),
      ...found
    ]);
    const collections = toStoredCollections(
      contents,
      available,
      new Date().toISOString()
    );
    await putCollections(table, userId, collections);

    // After the puts: a playlist is never missing while the run is going.
    const stored = await listCollections(table, userId);
    const vanished = vanishedCollections(
      stored.map(collection => collection.collectionId),
      collections
    );
    await deleteCollections(table, userId, vanished);

    await finishLibrarySync(table, userId);
    console.log('playlists sync done', {
      userId,
      playlists: collections.length,
      videos: videoIds.length,
      newItems: found.length,
      unavailable: collections.reduce(
        (sum, collection) => sum + collection.unavailableCount,
        0
      ),
      removedPlaylists: vanished.length
    });
  } catch (error) {
    const reason = expectedFailure(error);
    if (!reason) throw error;
    await finishLibrarySync(table, userId, reason);
  }
}

/** Null when the user is not connected (or disconnected meanwhile). */
async function accessTokenOf(
  config: PlaylistsSyncConfig,
  userId: string
): Promise<string | null> {
  if (!(await getConnection(config.tableName, userId))) return null;
  try {
    return await getAccessToken(config, userId);
  } catch (error) {
    if (error instanceof NotConnectedError) return null;
    throw error;
  }
}

/** Every playlist of the user's channel, all pages. */
async function readPlaylists(accessToken: string): Promise<Playlist[]> {
  const playlists = new Map<string, Playlist>();
  let pageToken: string | undefined;
  do {
    const page = await listMyPlaylists(accessToken, pageToken);
    for (const playlist of page.items) playlists.set(playlist.id, playlist);
    pageToken = page.nextPageToken ?? undefined;
  } while (pageToken);
  return [...playlists.values()];
}

/**
 * Every entry of every playlist, all pages, in YouTube's order. A playlist
 * deleted while being read is left out.
 */
async function readContents(
  accessToken: string,
  playlists: Playlist[]
): Promise<PlaylistContent[]> {
  const contents = new Map<string, PlaylistContent>();
  await inChunks(playlists, PARALLEL_PLAYLISTS, async playlist => {
    const content: PlaylistContent = { playlist, videoIds: [], hidden: 0 };
    let pageToken: string | undefined;
    do {
      const page = await listPlaylistEntries(
        accessToken,
        playlist.id,
        pageToken
      );
      if (!page) return;
      content.videoIds.push(...page.videoIds);
      content.hidden += page.hidden;
      pageToken = page.nextPageToken ?? undefined;
    } while (pageToken);
    contents.set(playlist.id, content);
  });
  return playlists.flatMap(playlist => contents.get(playlist.id) ?? []);
}

/**
 * Details of the videos never seen before, saved as Items. Shorts, lives
 * and premieres are kept: the user put them there. Returns the ids YouTube
 * knew (the others are private videos of other channels, or deleted).
 */
async function saveNewItems(
  table: string,
  accessToken: string,
  videoIds: string[]
): Promise<string[]> {
  const found: string[] = [];
  for (const group of chunk(videoIds, VIDEOS_PER_CALL)) {
    const videos = await listVideosAsUser(accessToken, group);
    await inChunks(videos.map(toItem), PARALLEL_WRITES, item =>
      saveItem(table, item)
    );
    found.push(...videos.map(video => video.id));
  }
  return found;
}

/** Errors that end the run as failed instead of being retried. */
function expectedFailure(error: unknown): LibrarySyncError | null {
  if (error instanceof ReconnectRequiredError) return 'reconnect';
  if (error instanceof GoogleApiError && error.code === 'quotaExceeded') {
    // Resets at midnight Pacific: retrying in a minute would fail again.
    return 'quota';
  }
  return null;
}
