// Google OAuth and YouTube Data API calls. Plain fetch, no AWS, no env reads.

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const YOUTUBE_API = 'https://www.googleapis.com/youtube/v3';
const TIMEOUT_MS = 5000;

export const YOUTUBE_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';

export type GoogleClient = { clientId: string; clientSecret: string };

/** Google refused a refresh token: revoked by the user, or expired. */
export class GoogleAuthRevokedError extends Error {
  constructor() {
    super('Google refused the refresh token');
    this.name = 'GoogleAuthRevokedError';
  }
}

/** Any other error answer from Google. Carries Google's error code only. */
export class GoogleApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super(`Google answered ${status} ${code}`);
    this.name = 'GoogleApiError';
    this.status = status;
    this.code = code;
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

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  scope?: string;
};

export async function exchangeCode(
  client: GoogleClient,
  params: { code: string; redirectUri: string; codeVerifier: string }
): Promise<{ accessToken: string; refreshToken?: string; scopes: string[] }> {
  const tokens = await postForm<TokenResponse>(TOKEN_URL, {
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
    const tokens = await postForm<TokenResponse>(TOKEN_URL, {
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
    await postForm<unknown>(REVOKE_URL, { token });
  } catch (error) {
    // 400 means the token was already invalid: nothing left to revoke.
    if (error instanceof GoogleApiError && error.status === 400) return;
    throw error;
  }
}

type ChannelsResponse = {
  items?: { id: string; snippet: { title: string } }[];
};

/** The channel of the signed-in Google account, or null if it has none. */
export async function getMyChannel(
  accessToken: string
): Promise<{ id: string; title: string } | null> {
  const result = await getYouTube<ChannelsResponse>(accessToken, '/channels', {
    part: 'snippet',
    mine: 'true'
  });
  const channel = result.items?.[0];
  return channel ? { id: channel.id, title: channel.snippet.title } : null;
}

type SubscriptionsResponse = {
  nextPageToken?: string;
  items?: {
    snippet: {
      title: string;
      resourceId: { channelId: string };
      thumbnails?: { default?: { url: string } };
    };
  }[];
};

export type Subscription = {
  channelId: string;
  title: string;
  thumbnailUrl?: string;
};

/** One page of 50 subscriptions, sorted by channel name. */
export async function listSubscriptions(
  accessToken: string,
  pageToken?: string
): Promise<{ items: Subscription[]; nextPageToken: string | null }> {
  const result = await getYouTube<SubscriptionsResponse>(
    accessToken,
    '/subscriptions',
    {
      part: 'snippet',
      mine: 'true',
      maxResults: '50',
      order: 'alphabetical',
      ...(pageToken ? { pageToken } : {})
    }
  );
  return {
    items: (result.items ?? []).map(({ snippet }) => {
      const thumbnailUrl = snippet.thumbnails?.default?.url;
      return {
        channelId: snippet.resourceId.channelId,
        title: snippet.title,
        ...(thumbnailUrl ? { thumbnailUrl } : {})
      };
    }),
    nextPageToken: result.nextPageToken ?? null
  };
}

async function postForm<T>(url: string, form: Record<string, string>) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  return readResponse<T>(response);
}

async function getYouTube<T>(
  accessToken: string,
  path: string,
  query: Record<string, string>
) {
  const response = await fetch(
    `${YOUTUBE_API}${path}?${new URLSearchParams(query).toString()}`,
    {
      headers: { authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    }
  );
  return readResponse<T>(response);
}

async function readResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  const body = parseJson(text);
  if (!response.ok) throw new GoogleApiError(response.status, errorCode(body));
  return body as T;
}

function parseJson(text: string): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    // An HTML error page, for example. The status code still tells the story.
    return undefined;
  }
}

/**
 * The token endpoint answers { error: 'invalid_grant' }, the YouTube API
 * answers { error: { errors: [{ reason: 'quotaExceeded' }] } }.
 */
function errorCode(body: unknown): string {
  if (typeof body !== 'object' || body === null || !('error' in body)) {
    return 'unknown';
  }
  const { error } = body;
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && error !== null && 'errors' in error) {
    const [first] = error.errors as { reason?: unknown }[];
    if (typeof first?.reason === 'string') return first.reason;
  }
  return 'unknown';
}
