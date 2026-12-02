// The YouTube connection use cases. No API Gateway types here: the handler
// does HTTP, this file does the rules.
import { createHash, randomBytes } from 'node:crypto';
import type {
  SyncRunResponse,
  YouTubeConnection,
  YouTubeSubscriptionsResponse
} from '@agreg/shared';
import { decrypt, encrypt, parseKey } from '../common/crypto';
import { sendJson } from '../common/sqs';
import { getSecureParameter } from '../common/ssm';
import {
  GoogleApiError,
  GoogleAuthRevokedError,
  YOUTUBE_SCOPE,
  buildConsentUrl,
  exchangeCode,
  getMyChannel,
  refreshAccessToken,
  revokeToken,
  type GoogleClient
} from './google.client';
import type { UserSyncMessage } from './sync.messages';
import {
  getCreators,
  getSyncRun,
  listFollows,
  releaseSyncRun,
  startSyncRun
} from './sync.repository';
import type { GoogleAuthConfig, YouTubeConfig } from './youtube.config';
import {
  CodeRejectedError,
  InvalidOAuthStateError,
  MissingRefreshTokenError,
  NoChannelError,
  NotConnectedError,
  ReconnectRequiredError,
  RedirectUriNotAllowedError,
  ScopeNotGrantedError,
  SyncAlreadyRunningError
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
  // A new account may follow other channels: bring follows and feed in line.
  await forceSync(config, userId);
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
  // With no connection, sync removes every follow and its feed entries.
  await forceSync(config, userId);
}

/** The Sync button: queue a user-sync, unless one is already running. */
export async function requestSync(
  config: YouTubeConfig,
  userId: string
): Promise<SyncRunResponse> {
  const connection = await getConnection(config.tableName, userId);
  if (!connection) throw new NotConnectedError();
  if (connection.status === 'needs_reconnect') {
    throw new ReconnectRequiredError();
  }

  if (!(await startSyncRun(config.tableName, userId))) {
    throw new SyncAlreadyRunningError();
  }
  try {
    await sendSyncMessage(config, userId);
  } catch (error) {
    // No message, no worker to end the run: free the lock right away.
    await releaseSyncRun(config.tableName, userId);
    throw error;
  }
  return { status: 'queued' };
}

/** What the browser polls while the Sync button spins. */
export async function getSyncStatus(
  config: YouTubeConfig,
  userId: string
): Promise<SyncRunResponse> {
  const run = await getSyncRun(config.tableName, userId);
  if (!run) return { status: 'idle' };

  const active = run.status === 'queued' || run.status === 'running';
  if (
    active &&
    run.lockExpiresAt &&
    run.lockExpiresAt < new Date().toISOString()
  ) {
    // The worker gave up (the message is in the dead-letter queue).
    return { status: 'failed', error: 'timeout' };
  }
  return {
    status: run.status,
    ...(run.finishedAt ? { finishedAt: run.finishedAt } : {}),
    ...(run.error ? { error: run.error } : {})
  };
}

/**
 * The channels the user follows, as of the last sync. Read from DynamoDB:
 * no YouTube call, no quota.
 */
export async function listMySubscriptions(
  config: YouTubeConfig,
  userId: string
): Promise<YouTubeSubscriptionsResponse> {
  const channelIds = await listFollows(config.tableName, userId);
  const creators = await getCreators(config.tableName, channelIds);
  creators.sort((a, b) => a.title.localeCompare(b.title));
  return { items: creators };
}

/**
 * A fresh Google access token for this user, from the stored refresh token.
 * Flags the connection when Google no longer accepts that token.
 */
export async function getAccessToken(
  config: GoogleAuthConfig,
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

async function googleClient(config: GoogleAuthConfig): Promise<GoogleClient> {
  return {
    clientId: config.clientId,
    clientSecret: await getSecureParameter(config.clientSecretParam)
  };
}

async function tokenKey(config: GoogleAuthConfig) {
  return parseKey(await getSecureParameter(config.tokenKeyParam));
}

/**
 * Connect and disconnect always resync, even over a running sync. A failure
 * is only logged: the connect itself worked, and the Sync button remains.
 */
async function forceSync(config: YouTubeConfig, userId: string) {
  try {
    await startSyncRun(config.tableName, userId, { force: true });
    await sendSyncMessage(config, userId);
  } catch (error) {
    console.warn('could not queue user sync', {
      userId,
      error: error instanceof Error ? error.message : 'unknown'
    });
  }
}

function sendSyncMessage(config: YouTubeConfig, userId: string) {
  const message: UserSyncMessage = { userId };
  return sendJson(config.userSyncQueueUrl, message);
}

function randomToken() {
  return randomBytes(32).toString('base64url');
}

function sha256Base64Url(value: string) {
  return createHash('sha256').update(value).digest('base64url');
}
