import {
  ConditionalCheckFailedException,
  DynamoDBClient
} from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  UpdateCommand
} from '@aws-sdk/lib-dynamodb';

const OAUTH_STATE_TTL_SECONDS = 600;
const CONNECTION_SK = 'YOUTUBE#CONNECTION';

export type OAuthState = { codeVerifier: string; redirectUri: string };

export type StoredConnection = {
  status: 'connected' | 'needs_reconnect';
  /** Absent once Google refused the token. */
  refreshTokenCiphertext?: string;
  channelId: string;
  channelTitle: string;
  connectedAt: string;
};

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const userPk = (userId: string) => `USER#${userId}`;
const stateSk = (state: string) => `OAUTHSTATE#${state}`;
const nowSeconds = () => Math.floor(Date.now() / 1000);

export async function saveOAuthState(
  tableName: string,
  userId: string,
  state: string,
  value: OAuthState
): Promise<void> {
  await client.send(
    new PutCommand({
      TableName: tableName,
      Item: {
        PK: userPk(userId),
        SK: stateSk(state),
        codeVerifier: value.codeVerifier,
        redirectUri: value.redirectUri,
        // DynamoDB TTL deletes the item after this time (epoch seconds).
        expiresAt: nowSeconds() + OAUTH_STATE_TTL_SECONDS
      }
    })
  );
}

/**
 * Deletes the state and returns it. Null if it never existed for this user,
 * was already used, or expired. A state therefore works exactly once.
 */
export async function consumeOAuthState(
  tableName: string,
  userId: string,
  state: string
): Promise<OAuthState | null> {
  const result = await client.send(
    new DeleteCommand({
      TableName: tableName,
      Key: { PK: userPk(userId), SK: stateSk(state) },
      ReturnValues: 'ALL_OLD'
    })
  );
  const item = result.Attributes;
  if (!item) return null;

  // TTL deletion can lag by hours, so the expiry is checked here too.
  const expiresAt: unknown = item['expiresAt'];
  if (typeof expiresAt !== 'number' || expiresAt < nowSeconds()) return null;

  return {
    codeVerifier: item['codeVerifier'] as string,
    redirectUri: item['redirectUri'] as string
  };
}

export async function getConnection(
  tableName: string,
  userId: string
): Promise<StoredConnection | null> {
  const result = await client.send(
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
  await client.send(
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
    await client.send(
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
  await client.send(
    new DeleteCommand({
      TableName: tableName,
      Key: { PK: userPk(userId), SK: CONNECTION_SK }
    })
  );
}
