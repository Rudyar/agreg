import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  BatchWriteCommand,
  DynamoDBDocumentClient,
  QueryCommand
} from '@aws-sdk/lib-dynamodb';
import type { FeedItem } from '@agreg/shared';

export const FEED_PAGE_SIZE = 20;

/** BatchWriteItem accepts at most 25 writes per call. */
const BATCH_WRITE_SIZE = 25;
const BATCH_WRITE_ATTEMPTS = 5;

export type FeedKey = { PK: string; SK: string };

type FeedRow = FeedItem & FeedKey;

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));

export async function readFeedPage(
  tableName: string,
  userId: string,
  startKey?: FeedKey
): Promise<{ items: FeedItem[]; nextKey: FeedKey | null }> {
  // Ask for one extra row to know whether another page exists.
  const result = await client.send(
    new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :feed)',
      ExpressionAttributeValues: { ':pk': `USER#${userId}`, ':feed': 'FEED#' },
      ScanIndexForward: false,
      Limit: FEED_PAGE_SIZE + 1,
      ExclusiveStartKey: startKey
    })
  );

  const rows = (result.Items ?? []) as FeedRow[];
  const page = rows.slice(0, FEED_PAGE_SIZE);
  const last = page.at(-1);

  return {
    items: page.map(row => ({
      id: row.id,
      title: row.title,
      channelId: row.channelId,
      channelTitle: row.channelTitle,
      thumbnailUrl: row.thumbnailUrl,
      publishedAt: row.publishedAt,
      durationSeconds: row.durationSeconds
    })),
    nextKey:
      rows.length > FEED_PAGE_SIZE && last ? { PK: last.PK, SK: last.SK } : null
  };
}

/**
 * Deletes every feed entry of these creators (ids like youtube#<channelId>),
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
    const result = await client.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :feed)',
        ExpressionAttributeValues: {
          ':pk': `USER#${userId}`,
          ':feed': 'FEED#'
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

  for (let i = 0; i < keys.length; i += BATCH_WRITE_SIZE) {
    await deleteBatch(tableName, keys.slice(i, i + BATCH_WRITE_SIZE));
  }
}

/**
 * DynamoDB may process only part of a batch when it is busy. The rest comes
 * back in UnprocessedItems and is sent again, with a growing pause.
 */
async function deleteBatch(tableName: string, keys: FeedKey[]): Promise<void> {
  let requests = keys.map(key => ({ DeleteRequest: { Key: key } }));
  for (let attempt = 1; requests.length > 0; attempt++) {
    if (attempt > BATCH_WRITE_ATTEMPTS) {
      throw new Error(`${requests.length} feed deletes left unprocessed`);
    }
    const result = await client.send(
      new BatchWriteCommand({ RequestItems: { [tableName]: requests } })
    );
    requests = (result.UnprocessedItems?.[tableName] ?? []) as typeof requests;
    if (requests.length > 0) {
      await new Promise(resolve => setTimeout(resolve, 100 * 2 ** attempt));
    }
  }
}
