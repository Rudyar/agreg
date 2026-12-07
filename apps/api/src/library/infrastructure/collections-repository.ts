// Collections: USER#<userId> / COLLECTION#<collectionId>, one row per
// playlist with its ordered item ids. Items themselves live on ITEM rows,
// shared with the feed.
import { GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import {
  batchWrite,
  db,
  optionalString,
  type Row
} from '../../common/infrastructure/dynamo';
import {
  COLLECTION_PREFIX,
  collectionSk,
  userPk
} from '../../common/infrastructure/table-keys';
import type { CollectionSummary, StoredCollection } from '../domain/collection';

/** Every collection of the user, in the source's order, without item ids. */
export async function listCollections(
  tableName: string,
  userId: string
): Promise<CollectionSummary[]> {
  const rows: Row[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const result = await db.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': userPk(userId),
          ':prefix': COLLECTION_PREFIX
        },
        // The item ids can weigh 100 KB per row: the list does not need them.
        ProjectionExpression:
          'collectionId, #source, title, thumbnailUrl, privacy, #position, itemCount, unavailableCount, syncedAt',
        ExpressionAttributeNames: {
          '#source': 'source',
          '#position': 'position'
        },
        ExclusiveStartKey: startKey
      })
    );
    rows.push(...(result.Items ?? []));
    startKey = result.LastEvaluatedKey;
  } while (startKey);

  return rows
    .map(row => ({
      ...toSummaryFields(row),
      itemCount: row['itemCount'] as number
    }))
    .sort((a, b) => a.position - b.position);
}

/** One collection with its item ids, or null. */
export async function getCollection(
  tableName: string,
  userId: string,
  collectionId: string
): Promise<StoredCollection | null> {
  const result = await db.send(
    new GetCommand({
      TableName: tableName,
      Key: { PK: userPk(userId), SK: collectionSk(collectionId) }
    })
  );
  const row = result.Item;
  if (!row) return null;
  return { ...toSummaryFields(row), itemIds: row['itemIds'] as string[] };
}

/** Whole rows: a refresh replaces each collection, list included. */
export async function putCollections(
  tableName: string,
  userId: string,
  collections: StoredCollection[]
): Promise<void> {
  await batchWrite(
    tableName,
    collections.map(collection => ({
      PutRequest: {
        Item: {
          PK: userPk(userId),
          SK: collectionSk(collection.collectionId),
          ...collection,
          // Kept beside the list, so the collections list can skip it.
          itemCount: collection.itemIds.length
        }
      }
    }))
  );
}

export async function deleteCollections(
  tableName: string,
  userId: string,
  collectionIds: string[]
): Promise<void> {
  await batchWrite(
    tableName,
    collectionIds.map(collectionId => ({
      DeleteRequest: {
        Key: { PK: userPk(userId), SK: collectionSk(collectionId) }
      }
    }))
  );
}

function toSummaryFields(row: Row): Omit<StoredCollection, 'itemIds'> {
  const thumbnailUrl = optionalString(row, 'thumbnailUrl');
  return {
    collectionId: row['collectionId'] as string,
    source: 'youtube',
    title: row['title'] as string,
    ...(thumbnailUrl ? { thumbnailUrl } : {}),
    privacy: row['privacy'] as StoredCollection['privacy'],
    position: row['position'] as number,
    unavailableCount: row['unavailableCount'] as number,
    syncedAt: row['syncedAt'] as string
  };
}
