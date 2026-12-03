// A consent in progress: USER#<userId> / OAUTHSTATE#<state>, with a TTL.
import { DeleteCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { db } from '../../../common/infrastructure/dynamo';
import {
  oauthStateSk,
  userPk
} from '../../../common/infrastructure/table-keys';

const OAUTH_STATE_TTL_SECONDS = 600;

export type OAuthState = { codeVerifier: string; redirectUri: string };

const nowSeconds = () => Math.floor(Date.now() / 1000);

export async function saveOAuthState(
  tableName: string,
  userId: string,
  state: string,
  value: OAuthState
): Promise<void> {
  await db.send(
    new PutCommand({
      TableName: tableName,
      Item: {
        PK: userPk(userId),
        SK: oauthStateSk(state),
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
  const result = await db.send(
    new DeleteCommand({
      TableName: tableName,
      Key: { PK: userPk(userId), SK: oauthStateSk(state) },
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
