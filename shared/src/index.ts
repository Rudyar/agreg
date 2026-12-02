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

export type YouTubeSubscriptionsResponse = {
  items: YouTubeSubscription[];
  nextPageToken: string | null;
};
