// The library refresh row: USER#<userId> / LIBRARY#youtube.
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  UpdateCommand
} from '@aws-sdk/lib-dynamodb';
import { db, optionalString } from '../../common/infrastructure/dynamo';
import {
  LIBRARY_SYNC_SK,
  userPk
} from '../../common/infrastructure/table-keys';
import {
  LIBRARY_SYNC_MINUTES,
  type LibrarySync,
  type LibrarySyncError
} from '../domain/library-sync';

const key = (userId: string) => ({ PK: userPk(userId), SK: LIBRARY_SYNC_SK });

const expiry = () =>
  new Date(Date.now() + LIBRARY_SYNC_MINUTES * 60_000).toISOString();

/**
 * Writes a queued refresh. False when one is already queued or running and
 * not expired: the caller sends no second message.
 */
export async function queueLibrarySync(
  tableName: string,
  userId: string
): Promise<boolean> {
  const now = new Date().toISOString();
  try {
    await db.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          ...key(userId),
          status: 'queued',
          requestedAt: now,
          expiresAt: expiry()
        },
        ConditionExpression:
          'attribute_not_exists(PK) OR #status IN (:done, :failed) OR expiresAt < :now',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':done': 'done',
          ':failed': 'failed',
          ':now': now
        }
      })
    );
    return true;
  } catch (error) {
    if (error instanceof ConditionalCheckFailedException) return false;
    throw error;
  }
}

/** The message could not be sent: no worker will ever end this run. */
export async function forgetLibrarySync(
  tableName: string,
  userId: string
): Promise<void> {
  await db.send(new DeleteCommand({ TableName: tableName, Key: key(userId) }));
}

export async function getLibrarySync(
  tableName: string,
  userId: string
): Promise<LibrarySync | null> {
  const result = await db.send(
    new GetCommand({ TableName: tableName, Key: key(userId) })
  );
  const row = result.Item;
  if (!row) return null;
  const expiresAt = optionalString(row, 'expiresAt');
  const finishedAt = optionalString(row, 'finishedAt');
  const error = optionalString(row, 'error');
  return {
    status: row['status'] as LibrarySync['status'],
    ...(expiresAt ? { expiresAt } : {}),
    ...(finishedAt ? { finishedAt } : {}),
    ...(error ? { error } : {})
  };
}

/**
 * The worker picked the message up. Also creates the row: the daily rule
 * sends messages without going through queueLibrarySync.
 */
export async function markLibrarySyncRunning(
  tableName: string,
  userId: string
): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: tableName,
      Key: key(userId),
      UpdateExpression:
        'SET #status = :running, startedAt = :now, expiresAt = :expires',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: {
        ':running': 'running',
        ':now': new Date().toISOString(),
        ':expires': expiry()
      }
    })
  );
}

/** Ends the refresh. No error means done. */
export async function finishLibrarySync(
  tableName: string,
  userId: string,
  error?: LibrarySyncError
): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: tableName,
      Key: key(userId),
      UpdateExpression: error
        ? 'SET #status = :status, finishedAt = :now, #error = :error REMOVE expiresAt'
        : 'SET #status = :status, finishedAt = :now REMOVE expiresAt, #error',
      ExpressionAttributeNames: { '#status': 'status', '#error': 'error' },
      ExpressionAttributeValues: {
        ':status': error ? 'failed' : 'done',
        ':now': new Date().toISOString(),
        ...(error ? { ':error': error } : {})
      }
    })
  );
}
