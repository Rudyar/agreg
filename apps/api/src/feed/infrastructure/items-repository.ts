// Items: ITEM#<itemId> / META, one row per piece of content, shared by every
// user who gets it in their feed. Feed rows only point here, so a title
// change is one write on the Item.
import { UpdateCommand } from '@aws-sdk/lib-dynamodb';
import {
  batchGet,
  db,
  optionalString,
  type Row
} from '../../common/infrastructure/dynamo';
import { itemKey } from '../../common/infrastructure/table-keys';
import type { Item } from '../domain/item';

/** The Items that exist, by itemId. */
export async function getItems(
  tableName: string,
  itemIds: string[]
): Promise<Map<string, Item>> {
  const rows = await batchGet(tableName, itemIds.map(itemKey));
  return new Map(rows.map(row => [row['itemId'] as string, toItem(row)]));
}

/**
 * Creates the Item, or refreshes what can change on YouTube (title,
 * thumbnail, duration, channel name). One UpdateItem does both, so running
 * it twice is harmless. fanOutDoneAt is never touched here.
 */
export async function saveItem(
  tableName: string,
  item: Omit<Item, 'fanOutDoneAt'>
): Promise<void> {
  const set = [
    'itemId = :itemId',
    '#source = :source',
    'creatorId = :creatorId',
    'creatorTitle = :creatorTitle',
    'title = :title',
    'publishedAt = :publishedAt',
    'durationSeconds = :durationSeconds',
    'createdAt = if_not_exists(createdAt, :now)'
  ];
  if (item.thumbnailUrl) set.push('thumbnailUrl = :thumbnailUrl');

  await db.send(
    new UpdateCommand({
      TableName: tableName,
      Key: itemKey(item.itemId),
      UpdateExpression:
        `SET ${set.join(', ')}` +
        (item.thumbnailUrl ? '' : ' REMOVE thumbnailUrl'),
      // source is a DynamoDB reserved word.
      ExpressionAttributeNames: { '#source': 'source' },
      ExpressionAttributeValues: {
        ':itemId': item.itemId,
        ':source': item.source,
        ':creatorId': item.creatorId,
        ':creatorTitle': item.creatorTitle,
        ':title': item.title,
        ':publishedAt': item.publishedAt,
        ':durationSeconds': item.durationSeconds,
        ':now': new Date().toISOString(),
        ...(item.thumbnailUrl ? { ':thumbnailUrl': item.thumbnailUrl } : {})
      }
    })
  );
}

/** Written last: before it, a retry gives the feed rows again. */
export async function markFanOutDone(
  tableName: string,
  itemId: string
): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: tableName,
      Key: itemKey(itemId),
      UpdateExpression: 'SET fanOutDoneAt = :now',
      ExpressionAttributeValues: { ':now': new Date().toISOString() }
    })
  );
}

function toItem(row: Row): Item {
  const thumbnailUrl = optionalString(row, 'thumbnailUrl');
  const fanOutDoneAt = optionalString(row, 'fanOutDoneAt');
  return {
    itemId: row['itemId'] as string,
    source: 'youtube',
    creatorId: row['creatorId'] as string,
    creatorTitle: row['creatorTitle'] as string,
    title: row['title'] as string,
    ...(thumbnailUrl ? { thumbnailUrl } : {}),
    publishedAt: row['publishedAt'] as string,
    durationSeconds: row['durationSeconds'] as number,
    ...(fanOutDoneAt ? { fanOutDoneAt } : {})
  };
}
