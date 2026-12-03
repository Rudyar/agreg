// GET /feed: one page of the user's feed, newest first.
import type { FeedResponse } from '@agreg/shared';
import { FEED_PREFIX, userPk } from '../../common/infrastructure/table-keys';
import { decodeCursor, encodeCursor } from '../domain/cursor';
import { InvalidCursorError } from '../domain/errors';
import { toFeedItem } from '../domain/item';
import { readFeedRows } from '../infrastructure/feed-rows-repository';
import { getItems } from '../infrastructure/items-repository';

export async function readFeed(
  tableName: string,
  userId: string,
  cursor?: string
): Promise<FeedResponse> {
  const startKey = cursor
    ? decodeCursor(cursor, { PK: userPk(userId), skPrefix: FEED_PREFIX })
    : undefined;
  if (cursor && !startKey) throw new InvalidCursorError();

  const page = await readFeedRows(tableName, userId, startKey);
  const items = await getItems(
    tableName,
    page.rows.map(row => row.itemId)
  );

  return {
    // Keep the feed order. An Item missing would be a bug: skip, not crash.
    items: page.rows.flatMap(row => {
      const item = items.get(row.itemId);
      return item ? [toFeedItem(item)] : [];
    }),
    nextCursor: page.nextKey ? encodeCursor(page.nextKey) : null
  };
}
