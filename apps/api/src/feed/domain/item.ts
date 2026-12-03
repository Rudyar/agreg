// An Item is one piece of content (a YouTube video today), stored once and
// shared by every feed that shows it.
import type { FeedItem } from '@agreg/shared';

export type Item = {
  /** 'youtube#<videoId>': the source keeps ids unique across sources. */
  itemId: string;
  source: 'youtube';
  /** 'youtube#<channelId>' */
  creatorId: string;
  creatorTitle: string;
  title: string;
  thumbnailUrl?: string;
  /** ISO 8601 from toISOString(), so it sorts as text. */
  publishedAt: string;
  durationSeconds: number;
  /** Set once every follower got a feed row. */
  fanOutDoneAt?: string;
};

/** What the API returns for one Item. */
export function toFeedItem(item: Item): FeedItem {
  return {
    id: item.itemId,
    source: item.source,
    title: item.title,
    creatorId: item.creatorId,
    creatorTitle: item.creatorTitle,
    ...(item.thumbnailUrl ? { thumbnailUrl: item.thumbnailUrl } : {}),
    publishedAt: item.publishedAt,
    durationSeconds: item.durationSeconds
  };
}
