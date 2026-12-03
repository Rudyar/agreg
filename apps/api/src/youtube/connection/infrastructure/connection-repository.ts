// The YouTube connection: USER#<userId> / YOUTUBE#CONNECTION. Holds the
// encrypted refresh token.
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  UpdateCommand
} from '@aws-sdk/lib-dynamodb';
import { db } from '../../../common/infrastructure/dynamo';
import {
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
  await db.send(
    new PutCommand({
      TableName: tableName,
      Item: {
        PK: userPk(userId),
        SK: CONNECTION_SK,
        status: 'connected',
        ...value,
        connectedAt: new Date().toISOString()
      }
    })
  );
}

/** Drops the dead token and flags the connection. No-op if it is gone. */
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
        UpdateExpression: 'SET #status = :status REMOVE refreshTokenCiphertext',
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
