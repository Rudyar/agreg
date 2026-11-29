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
