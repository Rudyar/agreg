// The daily sync list: GSI2, where every connected YouTube connection row
// sits under CONNECTED#youtube (see connection-repository).
import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import { db } from '../../../common/infrastructure/dynamo';
import {
  CONNECTED_LIST,
  GSI2,
  userIdOf
} from '../../../common/infrastructure/table-keys';

/** Ids of every user with a working YouTube connection (every page). */
export async function listConnectedUsers(tableName: string): Promise<string[]> {
  const userIds: string[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const result = await db.send(
      new QueryCommand({
        TableName: tableName,
        IndexName: GSI2,
        KeyConditionExpression: 'GSI2PK = :pk',
        ExpressionAttributeValues: { ':pk': CONNECTED_LIST },
        ExclusiveStartKey: startKey
      })
    );
    for (const item of result.Items ?? []) {
      userIds.push(userIdOf(item['PK'] as string));
    }
    startKey = result.LastEvaluatedKey;
  } while (startKey);
  return userIds;
}
