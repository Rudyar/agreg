// The YouTube connection: USER#<userId> / YOUTUBE#CONNECTION. Holds the
// encrypted refresh token. While connected, the row is also in GSI2, the list
// of users the daily job syncs.
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  UpdateCommand
} from '@aws-sdk/lib-dynamodb';
import { db } from '../../../common/infrastructure/dynamo';
import {
  CONNECTED_LIST,
  CONNECTION_SK,
  userPk
} from '../../../common/infrastructure/table-keys';

export type StoredConnection = {
  status: 'connected' | 'needs_reconnect';
  /** Absent once Google refused the token. */
  refreshTokenCiphertext?: string;
  channelId: string;
  channelTitle: string;
  connectedAt: string;
};

export async function getConnection(
  tableName: string,
  userId: string
): Promise<StoredConnection | null> {
  const result = await db.send(
    new GetCommand({
      TableName: tableName,
      Key: { PK: userPk(userId), SK: CONNECTION_SK },
      ConsistentRead: true
    })
  );
  const item = result.Item;
  if (!item) return null;

  const ciphertext: unknown = item['refreshTokenCiphertext'];
  return {
    status: item['status'] as StoredConnection['status'],
    ...(typeof ciphertext === 'string'
      ? { refreshTokenCiphertext: ciphertext }
      : {}),
    channelId: item['channelId'] as string,
    channelTitle: item['channelTitle'] as string,
    connectedAt: item['connectedAt'] as string
  };
}

export async function saveConnection(
  tableName: string,
  userId: string,
  value: {
    refreshTokenCiphertext: string;
    channelId: string;
    channelTitle: string;
  }
): Promise<void> {
  const connectedAt = new Date().toISOString();
  await db.send(
    new PutCommand({
      TableName: tableName,
      Item: {
        PK: userPk(userId),
        SK: CONNECTION_SK,
        status: 'connected',
        ...value,
        connectedAt,
        GSI2PK: CONNECTED_LIST,
        GSI2SK: connectedAt
      }
    })
  );
}

/**
 * Drops the dead token, flags the connection and takes it out of the daily
 * sync list. No-op if it is gone.
 */
export async function markNeedsReconnect(
  tableName: string,
  userId: string
): Promise<void> {
  try {
    await db.send(
      new UpdateCommand({
        TableName: tableName,
        Key: { PK: userPk(userId), SK: CONNECTION_SK },
        // status is a DynamoDB reserved word, hence the #status alias.
        UpdateExpression:
          'SET #status = :status REMOVE refreshTokenCiphertext, GSI2PK, GSI2SK',
        ConditionExpression: 'attribute_exists(PK)',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':status': 'needs_reconnect' }
      })
    );
  } catch (error) {
    // Disconnected in the meantime: nothing to flag.
    if (error instanceof ConditionalCheckFailedException) return;
    throw error;
  }
}

export async function deleteConnection(
  tableName: string,
  userId: string
): Promise<void> {
  await db.send(
    new DeleteCommand({
      TableName: tableName,
      Key: { PK: userPk(userId), SK: CONNECTION_SK }
    })
  );
}
