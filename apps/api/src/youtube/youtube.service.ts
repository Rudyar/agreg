// The YouTube connection use cases. No API Gateway types here: the handler
// does HTTP, this file does the rules.
import { createHash, randomBytes } from 'node:crypto';
import type {
  YouTubeConnection,
  YouTubeSubscriptionsResponse
} from '@agreg/shared';
import { decrypt, encrypt, parseKey } from '../common/crypto';
import { getSecureParameter } from '../common/ssm';
import {
  GoogleApiError,
  GoogleAuthRevokedError,
  YOUTUBE_SCOPE,
  buildConsentUrl,
  exchangeCode,
  getMyChannel,
  listSubscriptions,
  refreshAccessToken,
  revokeToken,
  type GoogleClient
} from './google.client';
import type { YouTubeConfig } from './youtube.config';
import {
  CodeRejectedError,
  InvalidOAuthStateError,
  MissingRefreshTokenError,
  NoChannelError,
  NotConnectedError,
  ReconnectRequiredError,
  RedirectUriNotAllowedError,
  ScopeNotGrantedError
} from './youtube.errors';
import {
  consumeOAuthState,
  deleteConnection,
  getConnection,
  markNeedsReconnect,
  saveConnection,
  saveOAuthState
} from './youtube.repository';

/** Saves a state and PKCE verifier, returns Google's consent URL. */
export async function startConnection(
  config: YouTubeConfig,
  userId: string,
  redirectUri: string
): Promise<string> {
  if (!config.redirectUris.includes(redirectUri)) {
    throw new RedirectUriNotAllowedError();
  }

  const state = randomToken();
  const codeVerifier = randomToken();
  await saveOAuthState(config.tableName, userId, state, {
    codeVerifier,
    redirectUri
  });

  return buildConsentUrl({
    clientId: config.clientId,
    redirectUri,
    state,
    codeChallenge: sha256Base64Url(codeVerifier)
  });
}

/** Trades Google's code for a refresh token, stored encrypted. */
export async function completeConnection(
  config: YouTubeConfig,
  userId: string,
  callback: { code: string; state: string }
): Promise<YouTubeConnection> {
  // Only a state this same user started, unused and under 10 minutes old.
  const saved = await consumeOAuthState(
    config.tableName,
    userId,
    callback.state
  );
  if (!saved) throw new InvalidOAuthStateError();

  let tokens: Awaited<ReturnType<typeof exchangeCode>>;
  try {
    tokens = await exchangeCode(await googleClient(config), {
      code: callback.code,
      redirectUri: saved.redirectUri,
      codeVerifier: saved.codeVerifier
    });
  } catch (error) {
    if (error instanceof GoogleApiError && error.code === 'invalid_grant') {
      throw new CodeRejectedError();
    }
    throw error;
  }

  if (!tokens.scopes.includes(YOUTUBE_SCOPE)) throw new ScopeNotGrantedError();
  if (!tokens.refreshToken) throw new MissingRefreshTokenError();

  const channel = await getMyChannel(tokens.accessToken);
  if (!channel) throw new NoChannelError();

  await saveConnection(config.tableName, userId, {
    refreshTokenCiphertext: encrypt(
      tokens.refreshToken,
      await tokenKey(config)
    ),
    channelId: channel.id,
    channelTitle: channel.title
  });
  return { status: 'connected', channelTitle: channel.title };
}

/** The status the UI shows. */
export async function getConnectionStatus(
  config: YouTubeConfig,
  userId: string
): Promise<YouTubeConnection> {
  const connection = await getConnection(config.tableName, userId);
  return connection
    ? { status: connection.status, channelTitle: connection.channelTitle }
    : { status: 'not_connected' };
}

/** Revokes at Google, then forgets the connection. */
export async function disconnect(
  config: YouTubeConfig,
  userId: string
): Promise<void> {
  const connection = await getConnection(config.tableName, userId);
  if (connection?.refreshTokenCiphertext) {
    try {
      const refreshToken = decrypt(
        connection.refreshTokenCiphertext,
        await tokenKey(config)
      );
      await revokeToken(refreshToken);
    } catch (error) {
      // Still delete: the user asked to disconnect, and can revoke on Google.
      console.warn('youtube revoke failed', {
        userId,
        error: error instanceof Error ? error.message : 'unknown'
      });
    }
  }
  await deleteConnection(config.tableName, userId);
}

/** One page of the user's subscriptions. */
export async function listMySubscriptions(
  config: YouTubeConfig,
  userId: string,
  pageToken?: string
): Promise<YouTubeSubscriptionsResponse> {
  return listSubscriptions(await getAccessToken(config, userId), pageToken);
}

/**
 * A fresh Google access token for this user, from the stored refresh token.
 * Flags the connection when Google no longer accepts that token.
 */
export async function getAccessToken(
  config: YouTubeConfig,
  userId: string
): Promise<string> {
  const connection = await getConnection(config.tableName, userId);
  if (!connection) throw new NotConnectedError();
  if (!connection.refreshTokenCiphertext) throw new ReconnectRequiredError();

  const refreshToken = decrypt(
    connection.refreshTokenCiphertext,
    await tokenKey(config)
  );
  try {
    return await refreshAccessToken(await googleClient(config), refreshToken);
  } catch (error) {
    if (error instanceof GoogleAuthRevokedError) {
      await markNeedsReconnect(config.tableName, userId);
      throw new ReconnectRequiredError();
    }
    throw error;
  }
}

async function googleClient(config: YouTubeConfig): Promise<GoogleClient> {
  return {
    clientId: config.clientId,
    clientSecret: await getSecureParameter(config.clientSecretParam)
  };
}

async function tokenKey(config: YouTubeConfig) {
  return parseKey(await getSecureParameter(config.tokenKeyParam));
}

function randomToken() {
  return randomBytes(32).toString('base64url');
}

function sha256Base64Url(value: string) {
  return createHash('sha256').update(value).digest('base64url');
}
