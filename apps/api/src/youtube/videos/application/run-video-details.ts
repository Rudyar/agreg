// video-details: turn video ids into Items and feed rows. The order of the
// writes is what makes a retry safe: Items first, feed rows next,
// fanOutDoneAt last.
import { inChunks } from '../../../common/async';
import { getSecureParameter } from '../../../common/infrastructure/ssm';
import type { FeedEntry } from '../../../feed/domain/feed-entry';
import { putFeedEntries } from '../../../feed/infrastructure/feed-rows-repository';
import {
  getItems,
  markFanOutDone,
  saveItem
} from '../../../feed/infrastructure/items-repository';
import type { VideoDetailsConfig } from '../../config';
import type { VideoDetailsMessage } from '../../domain/queue-messages';
import { listFollowers } from '../../infrastructure/follows-repository';
import { listVideos } from '../../infrastructure/youtube-data-api';
import { planVideoBatch } from '../domain/fan-out-plan';
import { belongsInFeed } from '../domain/feed-video';
import { toItem } from '../domain/video-to-item';

/** Writes sent to DynamoDB at the same time. */
const PARALLEL_WRITES = 10;

export async function runVideoDetails(
  config: VideoDetailsConfig,
  message: VideoDetailsMessage
): Promise<void> {
  const table = config.tableName;
  const apiKey = await getSecureParameter(config.apiKeyParam);

  // Always asked, even for known videos: that is how a new title arrives.
  const found = await listVideos(apiKey, message.itemIds);
  const videos = found.filter(belongsInFeed);
  const items = videos.map(toItem);
  const known = await getItems(
    table,
    items.map(item => item.itemId)
  );

  await inChunks(items, PARALLEL_WRITES, item => saveItem(table, item));

  const plan = planVideoBatch(
    items.map(item => ({
      itemId: item.itemId,
      fanOutDone: Boolean(known.get(item.itemId)?.fanOutDoneAt)
    })),
    message.backfillUserId
  );
  const byId = new Map(items.map(item => [item.itemId, item]));
  const followers = followersCache(table);

  const entries: FeedEntry[] = [];
  for (const { itemId, toFollowers, extraUserIds } of plan) {
    const item = byId.get(itemId);
    if (!item) continue;
    const userIds = new Set(extraUserIds);
    if (toFollowers) {
      for (const userId of await followers(item.creatorId)) userIds.add(userId);
    }
    for (const userId of userIds) {
      entries.push({
        userId,
        itemId,
        creatorId: item.creatorId,
        publishedAt: item.publishedAt
      });
    }
  }
  await putFeedEntries(table, entries);

  // Last: until this is written, a redelivered message redoes the fan-out.
  const fannedOut = plan.filter(step => step.toFollowers);
  await inChunks(fannedOut, PARALLEL_WRITES, step =>
    markFanOutDone(table, step.itemId)
  );

  console.log('video details done', {
    requested: message.itemIds.length,
    items: items.length,
    // Shorts, lives and upcoming videos.
    skipped: found.length - videos.length,
    fannedOut: fannedOut.length,
    feedRows: entries.length,
    backfill: Boolean(message.backfillUserId)
  });
}

/** One GSI1 query per channel per message, even with 10 of its videos. */
function followersCache(table: string) {
  const cache = new Map<string, Promise<string[]>>();
  return (creatorId: string) => {
    let followers = cache.get(creatorId);
    if (!followers) {
      followers = listFollowers(table, creatorId.slice('youtube#'.length));
      cache.set(creatorId, followers);
    }
    return followers;
  };
}
