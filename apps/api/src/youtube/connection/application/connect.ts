// Connect a YouTube account: consent URL, then the callback that stores the
// refresh token. A successful connect starts a sync.
import { createHash, randomBytes } from 'node:crypto';
import type { YouTubeConnection } from '@agreg/shared';
import { encrypt } from '../../../common/crypto';
import type { YouTubeConfig } from '../../config';
import {
  CodeRejectedError,
  InvalidOAuthStateError,
  MissingRefreshTokenError,
  NoChannelError,
  RedirectUriNotAllowedError,
  ScopeNotGrantedError
} from '../../domain/errors';
import { GoogleApiError } from '../../infrastructure/google-http';
import {
  YOUTUBE_SCOPE,
  buildConsentUrl,
  exchangeCode
} from '../../infrastructure/google-oauth';
import { getMyChannel } from '../../infrastructure/youtube-data-api';
import { forceUserSync } from '../../sync/application/request-sync';
import { saveConnection } from '../infrastructure/connection-repository';
import { googleClient, tokenKey } from '../infrastructure/google-credentials';
import {
  consumeOAuthState,
  saveOAuthState
} from '../infrastructure/oauth-state-repository';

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
  await forceUserSync(config, userId);
  return { status: 'connected', channelTitle: channel.title };
}

function randomToken() {
  return randomBytes(32).toString('base64url');
}

function sha256Base64Url(value: string) {
  return createHash('sha256').update(value).digest('base64url');
}
