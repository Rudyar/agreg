// Google OAuth: consent URL, code exchange, refresh and revoke.
import { z } from 'zod';
import { GoogleApiError, postForm } from './google-http';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';

const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

export const YOUTUBE_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';

export type GoogleClient = { clientId: string; clientSecret: string };

/** Google refused a refresh token: revoked by the user, or expired. */
export class GoogleAuthRevokedError extends Error {
  constructor() {
    super('Google refused the refresh token');
    this.name = 'GoogleAuthRevokedError';
  }
}

export function buildConsentUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const query = new URLSearchParams({
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    response_type: 'code',
    scope: YOUTUBE_SCOPE,
    // offline: Google returns a refresh token. consent: it does so every
    // time, not only on the first connect.
    access_type: 'offline',
    prompt: 'consent',
    state: params.state,
    code_challenge: params.codeChallenge,
    code_challenge_method: 'S256'
  });
  return `${AUTH_URL}?${query.toString()}`;
}

const TokenResponse = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().optional(),
  scope: z.string().optional()
});

export async function exchangeCode(
  client: GoogleClient,
  params: { code: string; redirectUri: string; codeVerifier: string }
): Promise<{ accessToken: string; refreshToken?: string; scopes: string[] }> {
  const tokens = await postForm(TOKEN_URL, TokenResponse, {
    grant_type: 'authorization_code',
    code: params.code,
    redirect_uri: params.redirectUri,
    code_verifier: params.codeVerifier,
    client_id: client.clientId,
    client_secret: client.clientSecret
  });
  return {
    accessToken: tokens.access_token,
    ...(tokens.refresh_token ? { refreshToken: tokens.refresh_token } : {}),
    scopes: tokens.scope?.split(' ') ?? []
  };
}

export async function refreshAccessToken(
  client: GoogleClient,
  refreshToken: string
): Promise<string> {
  try {
    const tokens = await postForm(TOKEN_URL, TokenResponse, {
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: client.clientId,
      client_secret: client.clientSecret
    });
    return tokens.access_token;
  } catch (error) {
    if (error instanceof GoogleApiError && error.code === 'invalid_grant') {
      throw new GoogleAuthRevokedError();
    }
    throw error;
  }
}

/** Revokes the token and every token issued with it. */
export async function revokeToken(token: string): Promise<void> {
  try {
    await postForm(REVOKE_URL, z.unknown(), { token });
  } catch (error) {
    // 400 means the token was already invalid: nothing left to revoke.
    if (error instanceof GoogleApiError && error.status === 400) return;
    throw error;
  }
}
