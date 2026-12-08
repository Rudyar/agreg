// Code shared by apps/web and apps/api (types, zod schemas, constants).
// Must stay runtime-agnostic: no DOM, no Node APIs.
// The web imports types only (import type), so zod stays out of its bundle.
import { z } from 'zod';

/** Where content comes from. Only YouTube today. */
export type Source = 'youtube';

export type FeedItem = {
  /** '<source>#<id>', for example 'youtube#dQw4w9WgXcQ'. */
  id: string;
  source: Source;
  title: string;
  /** '<source>#<id>' of the channel (or later, the account). */
  creatorId: string;
  creatorTitle: string;
  thumbnailUrl?: string;
  publishedAt: string;
  durationSeconds: number;
  /** Only once the user opened it, or marked it watched. */
  progress?: ItemProgress;
};

/** Where the user stopped in an item, and whether they watched it. */
export type ItemProgress = {
  positionSeconds: number;
  watched: boolean;
  updatedAt: string;
};

/** 24 hours: longer than any video, catches garbage. */
const MAX_POSITION_SECONDS = 24 * 3600;

/**
 * Body of PUT /progress/{source}/{externalId}: either where the player is
 * (sets watched near the end) or the watched toggle (unwatched rewinds).
 */
export const SaveProgressRequest = z.union([
  z.strictObject({
    positionSeconds: z.number().min(0).max(MAX_POSITION_SECONDS)
  }),
  z.strictObject({ watched: z.boolean() })
]);
export type SaveProgressRequest = z.infer<typeof SaveProgressRequest>;

export type FeedResponse = {
  items: FeedItem[];
  nextCursor: string | null;
};

export type YouTubeConnectionStatus =
  'not_connected' | 'connected' | 'needs_reconnect';

export type YouTubeConnection = {
  status: YouTubeConnectionStatus;
  /** Present once a channel was connected, even if it needs a reconnect. */
  channelTitle?: string;
};

export type StartConnectResponse = { authUrl: string };

/** Body of POST /youtube/connect. */
export const StartConnectRequest = z.object({
  redirectUri: z.string().min(1).max(512)
});
export type StartConnectRequest = z.infer<typeof StartConnectRequest>;

/** Body of POST /youtube/callback: what Google put in the redirect URL. */
export const CompleteConnectRequest = z.object({
  code: z.string().min(1).max(2048),
  state: z.string().min(1).max(128)
});
export type CompleteConnectRequest = z.infer<typeof CompleteConnectRequest>;

export type YouTubeSubscription = {
  channelId: string;
  title: string;
  thumbnailUrl?: string;
};

/** Every followed channel, as of the last sync, sorted by title. */
export type YouTubeSubscriptionsResponse = {
  items: YouTubeSubscription[];
};

/** State of the last subscription sync, as GET /youtube/sync returns it. */
export type SyncStatus = 'idle' | 'queued' | 'running' | 'done' | 'failed';

export type SyncRunResponse = {
  status: SyncStatus;
  /** When the last run ended, done or failed. */
  finishedAt?: string;
  /** Why the last run failed: 'reconnect', 'quota' or 'timeout'. */
  error?: string;
};

/** Who can see a playlist on its source. */
export type CollectionPrivacy = 'public' | 'unlisted' | 'private';

/** A list of items the user made on a source: a YouTube playlist today. */
export type Collection = {
  /** '<source>#<id>', for example 'youtube#PLxxxx'. */
  id: string;
  source: Source;
  title: string;
  thumbnailUrl?: string;
  privacy: CollectionPrivacy;
  /** Videos Agreg can show. */
  itemCount: number;
  /** Private or deleted videos of others: listed by YouTube, not shown. */
  unavailableCount: number;
};

/** GET /library/collections: every collection, in the source's order. */
export type CollectionsResponse = {
  items: Collection[];
  /** The last library refresh, same shape as the subscription sync. */
  sync: SyncRunResponse;
};

/** GET /library/collections/{source}/{externalId}/items: one page. */
export type CollectionItemsResponse = {
  collection: Collection;
  items: FeedItem[];
  nextCursor: string | null;
};
