// Rows that user-sync reads and writes: the sync run (lock + status), the
// user's follows and the creators they point to. Feed rows live in
// feed/feed.repository.
import {
  ConditionalCheckFailedException,
  DynamoDBClient
} from '@aws-sdk/client-dynamodb';
import {
  BatchGetCommand,
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand
} from '@aws-sdk/lib-dynamodb';
import type { SyncStatus } from '@agreg/shared';

/** A run that has not ended after this long is considered dead. */
const LOCK_MINUTES = 15;
const SYNC_SK = 'SYNC#youtube';
const FOLLOW_PREFIX = 'FOLLOW#youtube#';
/** BatchGetItem accepts at most 100 keys per call. */
const BATCH_GET_SIZE = 100;
const BATCH_GET_ATTEMPTS = 5;

export type SyncError = 'reconnect' | 'quota';

export type SyncRun = {
  status: Exclude<SyncStatus, 'idle'>;
  lockExpiresAt?: string;
  finishedAt?: string;
  error?: string;
};

export type Creator = {
  channelId: string;
  title: string;
  thumbnailUrl?: string;
};

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const userPk = (userId: string) => `USER#${userId}`;
const creatorPk = (channelId: string) => `CREATOR#youtube#${channelId}`;
const lockExpiry = () =>
  new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString();

/**
 * Takes the lock: writes a queued run. Returns false when another run still
 * holds it. `force` skips the check, for connect and disconnect, which must
 * always resync.
 */
export async function startSyncRun(
  tableName: string,
  userId: string,
  options: { force?: boolean } = {}
): Promise<boolean> {
  const now = new Date().toISOString();
  try {
    await client.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          PK: userPk(userId),
          SK: SYNC_SK,
          status: 'queued',
          requestedAt: now,
          lockExpiresAt: lockExpiry()
        },
        // Free when: no run yet, the last run ended, or it died (expired).
        ...(options.force
          ? {}
          : {
              ConditionExpression:
                'attribute_not_exists(PK) OR #status IN (:done, :failed) OR lockExpiresAt < :now',
              ExpressionAttributeNames: { '#status': 'status' },
              ExpressionAttributeValues: {
                ':done': 'done',
                ':failed': 'failed',
                ':now': now
              }
            })
      })
    );
    return true;
  } catch (error) {
    if (error instanceof ConditionalCheckFailedException) return false;
    throw error;
  }
}

/** Gives the lock back when the message could not be sent. */
export async function releaseSyncRun(
  tableName: string,
  userId: string
): Promise<void> {
  await client.send(
    new DeleteCommand({
      TableName: tableName,
      Key: { PK: userPk(userId), SK: SYNC_SK }
    })
  );
}

export async function getSyncRun(
  tableName: string,
  userId: string
): Promise<SyncRun | null> {
  const result = await client.send(
    new GetCommand({
      TableName: tableName,
      Key: { PK: userPk(userId), SK: SYNC_SK }
    })
  );
  const item = result.Item;
  if (!item) return null;
  return {
    status: item['status'] as SyncRun['status'],
    ...stringField(item, 'lockExpiresAt'),
    ...stringField(item, 'finishedAt'),
    ...stringField(item, 'error')
  };
}

/** The worker picked the message up. A retry gets a fresh 15 minutes. */
export async function markSyncRunning(
  tableName: string,
  userId: string
): Promise<void> {
  await client.send(
    new UpdateCommand({
      TableName: tableName,
      Key: { PK: userPk(userId), SK: SYNC_SK },
      UpdateExpression:
        'SET #status = :running, startedAt = :now, lockExpiresAt = :expires',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: {
        ':running': 'running',
        ':now': new Date().toISOString(),
        ':expires': lockExpiry()
      }
    })
  );
}

/** Ends the run and frees the lock. No error means done. */
export async function finishSyncRun(
  tableName: string,
  userId: string,
  error?: SyncError
): Promise<void> {
  await client.send(
    new UpdateCommand({
      TableName: tableName,
      Key: { PK: userPk(userId), SK: SYNC_SK },
      UpdateExpression: error
        ? 'SET #status = :status, finishedAt = :now, #error = :error REMOVE lockExpiresAt'
        : 'SET #status = :status, finishedAt = :now REMOVE lockExpiresAt, #error',
      ExpressionAttributeNames: { '#status': 'status', '#error': 'error' },
      ExpressionAttributeValues: {
        ':status': error ? 'failed' : 'done',
        ':now': new Date().toISOString(),
        ...(error ? { ':error': error } : {})
      }
    })
  );
}

/** Channel ids the user follows according to the database. */
export async function listFollows(
  tableName: string,
  userId: string
): Promise<string[]> {
  const channelIds: string[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const result = await client.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': userPk(userId),
          ':prefix': FOLLOW_PREFIX
        },
        ProjectionExpression: 'SK',
        ExclusiveStartKey: startKey
      })
    );
    for (const item of result.Items ?? []) {
      channelIds.push((item['SK'] as string).slice(FOLLOW_PREFIX.length));
    }
    startKey = result.LastEvaluatedKey;
  } while (startKey);
  return channelIds;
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
  await client.send(
    new UpdateCommand({
      TableName: tableName,
      Key: { PK: userPk(userId), SK: `${FOLLOW_PREFIX}${channelId}` },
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
  await client.send(
    new DeleteCommand({
      TableName: tableName,
      Key: { PK: userPk(userId), SK: `${FOLLOW_PREFIX}${channelId}` }
    })
  );
}

/**
 * Writes the channel's name and picture. Leaves the step 9 fields
 * (uploadsPlaylistId, lastCheckedAt) alone.
 */
export async function upsertCreator(
  tableName: string,
  creator: Creator
): Promise<void> {
  await client.send(
    new UpdateCommand({
      TableName: tableName,
      Key: { PK: creatorPk(creator.channelId), SK: 'META' },
      UpdateExpression: creator.thumbnailUrl
        ? 'SET title = :title, channelId = :channelId, thumbnailUrl = :thumbnailUrl'
        : 'SET title = :title, channelId = :channelId REMOVE thumbnailUrl',
      ExpressionAttributeValues: {
        ':title': creator.title,
        ':channelId': creator.channelId,
        ...(creator.thumbnailUrl
          ? { ':thumbnailUrl': creator.thumbnailUrl }
          : {})
      }
    })
  );
}

/** { key: value } when the item holds a string there, else {}. */
function stringField(
  item: Record<string, unknown>,
  key: 'lockExpiresAt' | 'finishedAt' | 'error'
): Partial<Record<typeof key, string>> {
  const value = item[key];
  return typeof value === 'string' ? { [key]: value } : {};
}

/** The creators' META rows. Missing rows are skipped. */
export async function getCreators(
  tableName: string,
  channelIds: string[]
): Promise<Creator[]> {
  const creators: Creator[] = [];
  for (let i = 0; i < channelIds.length; i += BATCH_GET_SIZE) {
    let keys: Record<string, unknown>[] = channelIds
      .slice(i, i + BATCH_GET_SIZE)
      .map(channelId => ({ PK: creatorPk(channelId), SK: 'META' }));

    // Keys DynamoDB skipped when busy come back in UnprocessedKeys.
    for (let attempt = 1; keys.length > 0; attempt++) {
      if (attempt > BATCH_GET_ATTEMPTS) {
        throw new Error(`${keys.length} creators left unread`);
      }
      const result = await client.send(
        new BatchGetCommand({
          RequestItems: {
            [tableName]: {
              Keys: keys,
              ProjectionExpression: 'channelId, title, thumbnailUrl'
            }
          }
        })
      );
      for (const item of result.Responses?.[tableName] ?? []) {
        const thumbnailUrl: unknown = item['thumbnailUrl'];
        creators.push({
          channelId: item['channelId'] as string,
          title: item['title'] as string,
          ...(typeof thumbnailUrl === 'string' ? { thumbnailUrl } : {})
        });
      }
      keys = result.UnprocessedKeys?.[tableName]?.Keys ?? [];
      if (keys.length > 0) {
        await new Promise(resolve => setTimeout(resolve, 100 * 2 ** attempt));
      }
    }
  }
  return creators;
}
