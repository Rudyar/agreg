// The messages on the sync queues. They are the only coupling between the
// sender and the worker, so they are parsed strictly: a bad message is a bug,
// it fails, and after 3 tries it lands in the dead-letter queue.
import { z } from 'zod';
import { chunk } from '../../common/async';
import { CreatorFollowersChanged } from './events';

/** video-details: one videos.list call accepts at most 50 ids. */
export const MAX_IDS_PER_MESSAGE = 50;

const Id = z.string().min(1).max(128);

/** user-sync queue: bring this user's follows up to date. */
export const UserSyncMessage = z.object({ userId: Id });
export type UserSyncMessage = z.infer<typeof UserSyncMessage>;

/**
 * video-details queue: fetch these videos and put them in the feeds.
 * backfillUserId: a user who just followed the channel, and must get these
 * videos even if they were already given to every other follower.
 */
export const VideoDetailsMessage = z.object({
  source: z.literal('youtube'),
  itemIds: z.array(Id).min(1).max(MAX_IDS_PER_MESSAGE),
  backfillUserId: Id.optional()
});
export type VideoDetailsMessage = z.infer<typeof VideoDetailsMessage>;

/**
 * playlists-sync queue: copy this user's playlists. Sent by the Refresh
 * button and, every day, by the UserSyncDue rule ($.detail).
 */
export const PlaylistsSyncMessage = z.object({ userId: Id });
export type PlaylistsSyncMessage = z.infer<typeof PlaylistsSyncMessage>;

export function parsePlaylistsSyncMessage(body: string): PlaylistsSyncMessage {
  return PlaylistsSyncMessage.parse(JSON.parse(body));
}

export function parseUserSyncMessage(body: string): UserSyncMessage {
  return UserSyncMessage.parse(JSON.parse(body));
}

/**
 * hub-jobs queue: the detail of a CreatorFollowersChanged event, which the
 * rule sends alone ($.detail).
 */
export function parseHubJobMessage(body: string): CreatorFollowersChanged {
  return CreatorFollowersChanged.parse(JSON.parse(body));
}

export function parseVideoDetailsMessage(body: string): VideoDetailsMessage {
  return VideoDetailsMessage.parse(JSON.parse(body));
}

/** Groups of at most 50 ids, the most one videos.list call takes. Pure. */
export function toVideoDetailsMessages(
  videoIds: string[],
  backfillUserId?: string
): VideoDetailsMessage[] {
  return chunk(videoIds, MAX_IDS_PER_MESSAGE).map(itemIds => ({
    source: 'youtube',
    itemIds,
    ...(backfillUserId ? { backfillUserId } : {})
  }));
}
