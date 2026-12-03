// The sync run row: USER#<userId> / SYNC#youtube.
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  UpdateCommand
} from '@aws-sdk/lib-dynamodb';
import { db } from '../../../common/infrastructure/dynamo';
import { SYNC_SK, userPk } from '../../../common/infrastructure/table-keys';
import { LOCK_MINUTES, type SyncError, type SyncRun } from '../domain/sync-run';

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
    await db.send(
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
  await db.send(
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
  const result = await db.send(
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
  await db.send(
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
  await db.send(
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

/** { key: value } when the item holds a string there, else {}. */
function stringField(
  item: Record<string, unknown>,
  key: 'lockExpiresAt' | 'finishedAt' | 'error'
): Partial<Record<typeof key, string>> {
  const value = item[key];
  return typeof value === 'string' ? { [key]: value } : {};
}
