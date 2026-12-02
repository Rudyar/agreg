import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { FeedItem } from '@agreg/shared';

export const FEED_PAGE_SIZE = 20;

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
