import {
  endExpiredSession,
  getValidUser,
  refreshSession
} from '@/auth/session';
import { ApiError, SessionExpiredError } from './errors';

/** Same-origin prefix: Vite proxies it in dev, CloudFront from phase 5. */
const API_BASE = '/api';

type ApiFetchOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  /** Let the request finish even if the page closes (small bodies only). */
  keepalive?: boolean;
};

/**
 * Calls the API with the access token. On a 401 it refreshes once and retries
 * once; if that still fails the session is ended and SessionExpiredError is
 * thrown.
 */
export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  const user = await getValidUser();
  if (!user) return expire();

  let response = await send(path, user.access_token, options);

  if (response.status === 401) {
    const refreshed = await refreshSession();
    if (!refreshed) return expire();
    response = await send(path, refreshed.access_token, options);
    if (response.status === 401) return expire();
  }

  if (!response.ok) throw await toApiError(response);
  // 204 No Content has no body to parse (DELETE routes).
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function send(path: string, accessToken: string, options: ApiFetchOptions) {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    // Access token, not ID token: the authorizer requires the openid scope.
    Authorization: `Bearer ${accessToken}`
  };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  return fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? null : JSON.stringify(options.body),
    signal: options.signal ?? null,
    keepalive: options.keepalive ?? false
  });
}

async function expire(): Promise<never> {
  await endExpiredSession();
  throw new SessionExpiredError();
}

async function toApiError(response: Response): Promise<ApiError> {
  let message = `Request failed (${response.status})`;
  try {
    const body: unknown = await response.json();
    if (
      typeof body === 'object' &&
      body !== null &&
      'error' in body &&
      typeof body.error === 'string'
    ) {
      message = body.error;
    }
  } catch {
    // Not JSON (proxy error page, for example): keep the generic message.
  }
  return new ApiError(response.status, message);
}
