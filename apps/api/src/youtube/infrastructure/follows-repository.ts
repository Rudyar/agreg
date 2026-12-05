// Follows: USER#<userId> / FOLLOW#youtube#<channelId>, with GSI1 to list a
// channel's followers. Written by sync, read by sync and videos.
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  QueryCommand,
  UpdateCommand
} from '@aws-sdk/lib-dynamodb';
import { inChunks } from '../../common/async';
import { db } from '../../common/infrastructure/dynamo';
import {
  FOLLOW_PREFIX,
  GSI1,
  creatorPk,
  followSk,
  userIdOf,
  userPk
} from '../../common/infrastructure/table-keys';
import type { StoredFollow } from '../domain/follow';

/** Writes sent to DynamoDB at the same time. */
const PARALLEL_WRITES = 10;

/** The user's follows according to the database. */
export async function listFollows(
  tableName: string,
  userId: string
): Promise<StoredFollow[]> {
  const follows: StoredFollow[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const result = await db.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': userPk(userId),
          ':prefix': FOLLOW_PREFIX
        },
        ProjectionExpression: 'SK, backfilledAt',
        ExclusiveStartKey: startKey
      })
    );
    for (const item of result.Items ?? []) {
      follows.push({
        channelId: (item['SK'] as string).slice(FOLLOW_PREFIX.length),
        backfilled: typeof item['backfilledAt'] === 'string'
      });
    }
    startKey = result.LastEvaluatedKey;
  } while (startKey);
  return follows;
}

/**
 * Creates the follow, or refreshes it. followedAt keeps its first value.
 * GSI1 lists a creator's followers, for the fan-out in step 9.
 */
export async function upsertFollow(
  tableName: string,
  userId: string,
  channelId: string
): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: tableName,
      Key: { PK: userPk(userId), SK: followSk(channelId) },
      UpdateExpression:
        'SET followedAt = if_not_exists(followedAt, :now), GSI1PK = :gsi1pk, GSI1SK = :gsi1sk',
      ExpressionAttributeValues: {
        ':now': new Date().toISOString(),
        ':gsi1pk': creatorPk(channelId),
        ':gsi1sk': userPk(userId)
      }
    })
  );
}

export async function deleteFollow(
  tableName: string,
  userId: string,
  channelId: string
): Promise<void> {
  await db.send(
    new DeleteCommand({
      TableName: tableName,
      Key: { PK: userPk(userId), SK: followSk(channelId) }
    })
  );
}

/**
 * Marks these follows as backfilled, once their last uploads are queued.
 * Only on rows that still exist: a follow removed meanwhile stays removed.
 */
export async function markFollowsBackfilled(
  tableName: string,
  userId: string,
  channelIds: string[]
): Promise<void> {
  const now = new Date().toISOString();
  await inChunks(channelIds, PARALLEL_WRITES, async channelId => {
    try {
      await db.send(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: userPk(userId), SK: followSk(channelId) },
          UpdateExpression: 'SET backfilledAt = :now',
          ConditionExpression: 'attribute_exists(PK)',
          ExpressionAttributeValues: { ':now': now }
        })
      );
    } catch (error) {
      if (!(error instanceof ConditionalCheckFailedException)) throw error;
    }
  });
}

/** Users who follow this channel, through GSI1 (every page). */
export async function listFollowers(
  tableName: string,
  channelId: string
): Promise<string[]> {
  const userIds: string[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const result = await db.send(
      new QueryCommand({
        TableName: tableName,
        IndexName: GSI1,
        KeyConditionExpression: 'GSI1PK = :pk',
        ExpressionAttributeValues: { ':pk': creatorPk(channelId) },
        ExclusiveStartKey: startKey
      })
    );
    for (const item of result.Items ?? []) {
      userIds.push(userIdOf(item['GSI1SK'] as string));
    }
    startKey = result.LastEvaluatedKey;
  } while (startKey);
  return userIds;
}

/**
 * Does anyone follow this channel? One GSI1 item is enough to know. GSI1 is
 * eventually consistent: a follow written a second ago may not show yet,
 * which is why hub-jobs messages wait 30 seconds.
 */
export async function hasFollowers(
  tableName: string,
  channelId: string
): Promise<boolean> {
  const result = await db.send(
    new QueryCommand({
      TableName: tableName,
      IndexName: GSI1,
      KeyConditionExpression: 'GSI1PK = :pk',
      ExpressionAttributeValues: { ':pk': creatorPk(channelId) },
      Limit: 1
    })
  );
  return (result.Count ?? 0) > 0;
}
