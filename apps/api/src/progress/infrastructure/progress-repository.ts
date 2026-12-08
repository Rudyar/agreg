// Watch progress rows: USER#<userId> / PROGRESS#<itemId>. Each write is one
// UpdateItem that creates the row if needed and returns it as stored.
import { UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { batchGet, db, type Row } from '../../common/infrastructure/dynamo';
import { progressKey } from '../../common/infrastructure/table-keys';
import type { Progress } from '../domain/progress';

/** The progress of these items, by itemId. Items never opened are absent. */
export async function getProgress(
  tableName: string,
  userId: string,
  itemIds: string[]
): Promise<Map<string, Progress>> {
  if (itemIds.length === 0) return new Map();
  const rows = await batchGet(
    tableName,
    itemIds.map(itemId => progressKey(userId, itemId))
  );
  return new Map(rows.map(row => [row['itemId'] as string, toProgress(row)]));
}

/**
 * Saves where the player is. Sets watched when markWatched, otherwise keeps
 * it as it was (false on a new row): rewinding never unwatches.
 */
export async function savePosition(
  tableName: string,
  userId: string,
  itemId: string,
  update: { positionSeconds: number; markWatched: boolean }
): Promise<Progress> {
  const result = await db.send(
    new UpdateCommand({
      TableName: tableName,
      Key: progressKey(userId, itemId),
      UpdateExpression:
        'SET itemId = :itemId, positionSeconds = :position, updatedAt = :now, ' +
        (update.markWatched
          ? 'watched = :true'
          : 'watched = if_not_exists(watched, :false)'),
      ExpressionAttributeValues: {
        ':itemId': itemId,
        ':position': update.positionSeconds,
        ':now': new Date().toISOString(),
        ...(update.markWatched ? { ':true': true } : { ':false': false })
      },
      ReturnValues: 'ALL_NEW'
    })
  );
  return toProgress(result.Attributes ?? {});
}

/** Saves the watched toggle, and the position when it is given. */
export async function saveWatched(
  tableName: string,
  userId: string,
  itemId: string,
  update: { watched: boolean; positionSeconds?: number }
): Promise<Progress> {
  const position = update.positionSeconds;
  const result = await db.send(
    new UpdateCommand({
      TableName: tableName,
      Key: progressKey(userId, itemId),
      UpdateExpression:
        'SET itemId = :itemId, watched = :watched, updatedAt = :now, ' +
        (position === undefined
          ? 'positionSeconds = if_not_exists(positionSeconds, :zero)'
          : 'positionSeconds = :position'),
      ExpressionAttributeValues: {
        ':itemId': itemId,
        ':watched': update.watched,
        ':now': new Date().toISOString(),
        ...(position === undefined ? { ':zero': 0 } : { ':position': position })
      },
      ReturnValues: 'ALL_NEW'
    })
  );
  return toProgress(result.Attributes ?? {});
}

function toProgress(row: Row): Progress {
  return {
    itemId: row['itemId'] as string,
    positionSeconds:
      typeof row['positionSeconds'] === 'number' ? row['positionSeconds'] : 0,
    watched: row['watched'] === true,
    updatedAt: row['updatedAt'] as string
  };
}
