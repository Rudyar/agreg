// Feed rows: USER#<userId> / FEED#<publishedAt>#<itemId>. Thin on purpose:
// they say which Item is in whose feed, in which order. The content lives
// on the Item (items-repository).
import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import { batchWrite, db } from '../../common/infrastructure/dynamo';
import {
  FEED_PREFIX,
  feedSk,
  userPk
} from '../../common/infrastructure/table-keys';
import type { FeedKey } from '../domain/cursor';
import type { FeedEntry } from '../domain/feed-entry';

export const FEED_PAGE_SIZE = 20;

/** One page of rows, newest first, and the key to continue from. */
export async function readFeedRows(
  tableName: string,
  userId: string,
  startKey?: FeedKey
): Promise<{ rows: { itemId: string }[]; nextKey: FeedKey | null }> {
  // Ask for one extra row to know whether another page exists.
  const result = await db.send(
    new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :feed)',
      ExpressionAttributeValues: {
        ':pk': userPk(userId),
        ':feed': FEED_PREFIX
      },
      ProjectionExpression: 'PK, SK, itemId',
      ScanIndexForward: false,
      Limit: FEED_PAGE_SIZE + 1,
      ExclusiveStartKey: startKey
    })
  );

  const rows = (result.Items ?? []) as (FeedKey & { itemId?: string })[];
  const page = rows.slice(0, FEED_PAGE_SIZE);
  const last = page.at(-1);
  return {
    // Rows without itemId are from before the thin feed: they are skipped.
    rows: page.flatMap(row => (row.itemId ? [{ itemId: row.itemId }] : [])),
    nextKey:
      rows.length > FEED_PAGE_SIZE && last ? { PK: last.PK, SK: last.SK } : null
  };
}

/** Writes feed rows. The same row written twice is identical: no duplicate. */
export async function putFeedEntries(
  tableName: string,
  entries: FeedEntry[]
): Promise<void> {
  await batchWrite(
    tableName,
    entries.map(entry => ({
      PutRequest: {
        Item: {
          PK: userPk(entry.userId),
          SK: feedSk(entry.publishedAt, entry.itemId),
          itemId: entry.itemId,
          creatorId: entry.creatorId,
          publishedAt: entry.publishedAt
        }
      }
    }))
  );
}

/**
 * Deletes every feed row of these creators (ids like youtube#<channelId>),
 * after an unfollow. Reads the whole feed: fine for something this rare.
 */
export async function deleteFeedEntriesOfCreators(
  tableName: string,
  userId: string,
  creatorIds: string[]
): Promise<void> {
  const gone = new Set(creatorIds);
  const keys: FeedKey[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const result = await db.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :feed)',
        ExpressionAttributeValues: {
          ':pk': userPk(userId),
          ':feed': FEED_PREFIX
        },
        ProjectionExpression: 'PK, SK, creatorId',
        ExclusiveStartKey: startKey
      })
    );
    for (const item of result.Items ?? []) {
      if (gone.has(item['creatorId'] as string)) {
        keys.push({ PK: item['PK'] as string, SK: item['SK'] as string });
      }
    }
    startKey = result.LastEvaluatedKey;
  } while (startKey);

  await batchWrite(
    tableName,
    keys.map(key => ({ DeleteRequest: { Key: key } }))
  );
}
