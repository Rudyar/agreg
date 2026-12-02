// Code shared by apps/web and apps/api (types, zod schemas, constants).
// Must stay runtime-agnostic: no DOM, no Node APIs.

export type FeedItem = {
  id: string;
  title: string;
  channelId: string;
  channelTitle: string;
  thumbnailUrl?: string;
  publishedAt: string;
  durationSeconds: number;
};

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
