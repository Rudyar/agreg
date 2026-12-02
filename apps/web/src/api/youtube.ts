import type {
  StartConnectResponse,
  YouTubeConnection,
  YouTubeSubscriptionsResponse
} from '@agreg/shared';
import { apiFetch } from './client';

/** Registered on the Google OAuth client and in YOUTUBE_REDIRECT_URIS. */
export const YOUTUBE_CALLBACK_PATH = '/youtube/callback';

export function startConnect(): Promise<StartConnectResponse> {
  return apiFetch<StartConnectResponse>('/youtube/connect', {
    method: 'POST',
    body: { redirectUri: `${window.location.origin}${YOUTUBE_CALLBACK_PATH}` }
  });
}

export function finishConnect(
  code: string,
  state: string
): Promise<YouTubeConnection> {
  return apiFetch<YouTubeConnection>('/youtube/callback', {
    method: 'POST',
    body: { code, state }
  });
}

export function getConnection(
  signal?: AbortSignal
): Promise<YouTubeConnection> {
  return apiFetch<YouTubeConnection>(
    '/youtube/connection',
    signal ? { signal } : {}
  );
}

export function disconnect(): Promise<void> {
  return apiFetch<undefined>('/youtube/connection', { method: 'DELETE' });
}

export function listSubscriptions(
  pageToken: string | null
): Promise<YouTubeSubscriptionsResponse> {
  const query = pageToken ? `?pageToken=${encodeURIComponent(pageToken)}` : '';
  return apiFetch<YouTubeSubscriptionsResponse>(
    `/youtube/subscriptions${query}`
  );
}
