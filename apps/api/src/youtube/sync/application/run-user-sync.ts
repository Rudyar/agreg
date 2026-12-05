// user-sync: make the stored follows match what YouTube says the user
// follows, then queue the latest uploads of the channels that need a check.
// Every step can run twice safely, because SQS may deliver the same message
// twice.
import { chunk, inChunks } from '../../../common/async';
import { sendJsonBatch } from '../../../common/infrastructure/sqs';
import { getSecureParameter } from '../../../common/infrastructure/ssm';
import { deleteFeedEntriesOfCreators } from '../../../feed/infrastructure/feed-rows-repository';
import { getAccessToken } from '../../connection/application/access-token';
import { getConnection } from '../../connection/infrastructure/connection-repository';
import type { UserSyncConfig } from '../../config';
import type { Creator, StoredCreator } from '../../domain/creator';
import { NotConnectedError, ReconnectRequiredError } from '../../domain/errors';
import { toVideoDetailsMessages } from '../../domain/queue-messages';
import {
  getCreators,
  markCreatorChecked,
  setUploadsPlaylist,
  upsertCreator
} from '../../infrastructure/creators-repository';
import {
  deleteFollow,
  listFollows,
  markFollowsBackfilled,
  upsertFollow
} from '../../infrastructure/follows-repository';
import { GoogleApiError } from '../../infrastructure/google-http';
import {
  listRecentUploads,
  listSubscribedAmong,
  listSubscriptions,
  listUploadsPlaylists
} from '../../infrastructure/youtube-data-api';
import { selectCreatorsToCheck } from '../domain/creators-to-check';
import { diffFollows } from '../domain/follows-diff';
import type { SyncError } from '../domain/sync-run';
import {
  finishSyncRun,
  markSyncRunning
} from '../infrastructure/sync-run-repository';

/** Writes sent to DynamoDB at the same time. */
const PARALLEL_WRITES = 10;

/** playlistItems.list calls in flight at the same time. */
const PARALLEL_PLAYLIST_CALLS = 5;

/** Latest uploads read per channel. */
const RECENT_UPLOADS = 10;

/** channels.list and subscriptions.list accept 50 ids per call. */
const CHANNELS_PER_CALL = 50;

/**
 * Throws only for errors worth a retry (Google 5xx, timeouts, DynamoDB).
 * Revoked access and quota end the run as failed instead.
 */
export async function runUserSync(
  config: UserSyncConfig,
  userId: string
): Promise<void> {
  const table = config.tableName;
  await markSyncRunning(table, userId);

  try {
    const subscriptions = await readSubscriptions(config, userId);
    if (!subscriptions) {
      // Disconnected meanwhile: keep follows and feed for the next connect.
      await finishSyncRun(table, userId);
      console.log('user sync skipped: not connected', { userId });
      return;
    }
    const { accessToken, creators: current, totalResults } = subscriptions;
    const stored = await listFollows(table, userId);
    const { added, gone: missing } = diffFollows(stored, current);

    // The paging drops channels at random: a stored follow missing from
    // it is removed only once YouTube confirms it is gone.
    const kept = await stillSubscribed(accessToken, missing);
    const gone = missing.filter(channelId => !kept.has(channelId));
    const following = [...current.map(creator => creator.channelId), ...kept];
    const { toBackfill } = diffFollows(
      stored,
      following.map(channelId => ({ channelId }))
    );

    await inChunks(current, PARALLEL_WRITES, async creator => {
      await upsertCreator(table, creator);
      await upsertFollow(table, userId, creator.channelId);
    });
    await removeFollows(table, userId, gone);

    const queued = await queueRecentUploads(
      config,
      userId,
      following,
      new Set(toBackfill)
    );

    await finishSyncRun(table, userId);
    console.log('user sync done', {
      userId,
      following: following.length,
      listed: current.length,
      totalResults,
      added,
      removed: gone,
      keptAfterCheck: [...kept],
      backfilled: toBackfill.length,
      queuedVideos: queued
    });
  } catch (error) {
    const reason = expectedFailure(error);
    if (!reason) throw error;
    await finishSyncRun(table, userId, reason);
  }
}

/**
 * Every subscription, all pages, each channel once: YouTube's
 * paging can return the same channel on two pages. Null when the user is
 * not connected: then the sync must change nothing.
 */
async function readSubscriptions(
  config: UserSyncConfig,
  userId: string
): Promise<{
  accessToken: string;
  creators: Creator[];
  totalResults: number | null;
} | null> {
  if (!(await getConnection(config.tableName, userId))) return null;

  let accessToken: string;
  try {
    accessToken = await getAccessToken(config, userId);
  } catch (error) {
    // Disconnected between the two reads.
    if (error instanceof NotConnectedError) return null;
    throw error;
  }

  const creators = new Map<string, Creator>();
  let totalResults: number | null = null;
  let pageToken: string | undefined;
  do {
    const page = await listSubscriptions(accessToken, pageToken);
    for (const creator of page.items) creators.set(creator.channelId, creator);
    totalResults = page.totalResults ?? totalResults;
    pageToken = page.nextPageToken ?? undefined;
  } while (pageToken);
  return { accessToken, creators: [...creators.values()], totalResults };
}

/** The channels among these that the user is still subscribed to. */
async function stillSubscribed(
  accessToken: string,
  channelIds: string[]
): Promise<Set<string>> {
  const subscribed = new Set<string>();
  for (const group of chunk(channelIds, CHANNELS_PER_CALL)) {
    for (const id of await listSubscribedAmong(accessToken, group)) {
      subscribed.add(id);
    }
  }
  return subscribed;
}

/**
 * Feed first, follows last: if the Lambda dies in between, the follows are
 * still there, so the next run sees them as gone and finishes.
 */
async function removeFollows(table: string, userId: string, gone: string[]) {
  if (gone.length === 0) return;
  await deleteFeedEntriesOfCreators(
    table,
    userId,
    gone.map(channelId => `youtube#${channelId}`)
  );
  await inChunks(gone, PARALLEL_WRITES, channelId =>
    deleteFollow(table, userId, channelId)
  );
}

/**
 * Reads the latest uploads of the channels due for a check and sends their
 * ids to video-details. The ones to backfill go in messages that name the
 * user, so they reach this feed even if the videos are already known.
 * Returns how many ids were sent.
 */
async function queueRecentUploads(
  config: UserSyncConfig,
  userId: string,
  channelIds: string[],
  toBackfill: ReadonlySet<string>
): Promise<number> {
  const table = config.tableName;
  const creators = await getCreators(table, channelIds);
  const due = selectCreatorsToCheck(
    creators,
    toBackfill,
    new Date(),
    config.recheckMinutes
  );
  if (due.length === 0) return 0;

  const apiKey = await getSecureParameter(config.apiKeyParam);
  const playlists = await uploadsPlaylists(table, apiKey, creators, due);

  const backfillIds: string[] = [];
  const routineIds: string[] = [];
  await inChunks(due, PARALLEL_PLAYLIST_CALLS, async channelId => {
    const playlistId = playlists.get(channelId);
    if (!playlistId) return;
    const videoIds = await listRecentUploads(
      apiKey,
      playlistId,
      RECENT_UPLOADS
    );
    (toBackfill.has(channelId) ? backfillIds : routineIds).push(...videoIds);
  });

  await sendJsonBatch(config.videoDetailsQueueUrl, [
    ...toVideoDetailsMessages(routineIds),
    ...toVideoDetailsMessages(backfillIds, userId)
  ]);

  // After the send: if the Lambda dies before this, the retry backfills
  // them again (harmless) instead of never.
  await markFollowsBackfilled(table, userId, [...toBackfill]);

  // Last: if the Lambda dies before this, the next sync checks them again.
  const checkedAt = new Date().toISOString();
  await inChunks(due, PARALLEL_WRITES, channelId =>
    markCreatorChecked(table, channelId, checkedAt)
  );
  return backfillIds.length + routineIds.length;
}

/**
 * The uploads playlist of each due channel. Read from YouTube only for the
 * channels that never had it, 50 per call, then stored for good.
 */
async function uploadsPlaylists(
  table: string,
  apiKey: string,
  creators: StoredCreator[],
  due: string[]
): Promise<Map<string, string>> {
  const known = new Map<string, string>();
  for (const creator of creators) {
    if (creator.uploadsPlaylistId) {
      known.set(creator.channelId, creator.uploadsPlaylistId);
    }
  }

  const missing = due.filter(channelId => !known.has(channelId));
  for (const group of chunk(missing, CHANNELS_PER_CALL)) {
    const found = await listUploadsPlaylists(apiKey, group);
    await inChunks([...found], PARALLEL_WRITES, async ([channelId, id]) => {
      await setUploadsPlaylist(table, channelId, id);
      known.set(channelId, id);
    });
  }
  return known;
}

/** Errors that end the run as failed instead of being retried. */
function expectedFailure(error: unknown): SyncError | null {
  if (error instanceof ReconnectRequiredError) {
    // Nothing is deleted: the follows come back once the user reconnects.
    return 'reconnect';
  }
  if (error instanceof GoogleApiError && error.code === 'quotaExceeded') {
    // Resets at midnight Pacific: retrying in a minute would fail again.
    return 'quota';
  }
  return null;
}
