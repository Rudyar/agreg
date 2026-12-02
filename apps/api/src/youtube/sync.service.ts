// user-sync: make the stored follows match what YouTube says the user
// follows. Every step can run twice safely, because SQS may deliver the
// same message twice.
import { deleteFeedEntriesOfCreators } from '../feed/feed.repository';
import { GoogleApiError, listSubscriptions } from './google.client';
import type { GoogleAuthConfig } from './youtube.config';
import { NotConnectedError, ReconnectRequiredError } from './youtube.errors';
import { getConnection } from './youtube.repository';
import { getAccessToken } from './youtube.service';
import {
  type Creator,
  deleteFollow,
  finishSyncRun,
  listFollows,
  markSyncRunning,
  upsertCreator,
  upsertFollow
} from './sync.repository';

/** Writes sent to DynamoDB at the same time. */
const PARALLEL_WRITES = 10;

/**
 * Throws only for errors worth a retry (Google 5xx, timeouts, DynamoDB).
 * Revoked access and quota end the run as failed instead.
 */
export async function runUserSync(
  config: GoogleAuthConfig,
  userId: string
): Promise<void> {
  const table = config.tableName;
  await markSyncRunning(table, userId);

  let current: Creator[];
  try {
    current = await readSubscriptions(config, userId);
  } catch (error) {
    if (error instanceof ReconnectRequiredError) {
      // Nothing is deleted: the follows come back once the user reconnects.
      await finishSyncRun(table, userId, 'reconnect');
      return;
    }
    if (error instanceof GoogleApiError && error.code === 'quotaExceeded') {
      // Resets at midnight Pacific: retrying in a minute would fail again.
      await finishSyncRun(table, userId, 'quota');
      return;
    }
    throw error;
  }

  const { gone } = diffFollows(await listFollows(table, userId), current);

  await inChunks(current, PARALLEL_WRITES, async creator => {
    await upsertCreator(table, creator);
    await upsertFollow(table, userId, creator.channelId);
  });

  if (gone.length > 0) {
    // Feed first, follows last: if the Lambda dies in between, the follows
    // are still there, so the next run sees them as gone and finishes.
    await deleteFeedEntriesOfCreators(
      table,
      userId,
      gone.map(channelId => `youtube#${channelId}`)
    );
    await inChunks(gone, PARALLEL_WRITES, channelId =>
      deleteFollow(table, userId, channelId)
    );
  }

  await finishSyncRun(table, userId);
  console.log('user sync done', {
    userId,
    following: current.length,
    removed: gone.length
  });
}

/**
 * Stored follows no longer in the subscriptions. Pure, so it is tested
 * without AWS.
 */
export function diffFollows(
  stored: string[],
  current: Pick<Creator, 'channelId'>[]
): { gone: string[] } {
  const currentIds = new Set(current.map(creator => creator.channelId));
  return { gone: stored.filter(channelId => !currentIds.has(channelId)) };
}

/**
 * Every subscription, all pages. No connection means the user follows
 * nothing: that is what empties the feed after a disconnect.
 */
async function readSubscriptions(
  config: GoogleAuthConfig,
  userId: string
): Promise<Creator[]> {
  if (!(await getConnection(config.tableName, userId))) return [];

  let accessToken: string;
  try {
    accessToken = await getAccessToken(config, userId);
  } catch (error) {
    // Disconnected between the two reads.
    if (error instanceof NotConnectedError) return [];
    throw error;
  }

  const creators: Creator[] = [];
  let pageToken: string | undefined;
  do {
    const page = await listSubscriptions(accessToken, pageToken);
    creators.push(...page.items);
    pageToken = page.nextPageToken ?? undefined;
  } while (pageToken);
  return creators;
}

async function inChunks<T>(
  values: T[],
  size: number,
  run: (value: T) => Promise<void>
): Promise<void> {
  for (let i = 0; i < values.length; i += size) {
    await Promise.all(values.slice(i, i + size).map(run));
  }
}
