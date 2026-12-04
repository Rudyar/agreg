import type {
  CompleteConnectRequest,
  StartConnectRequest,
  StartConnectResponse,
  SyncRunResponse,
  YouTubeConnection,
  YouTubeSubscriptionsResponse
} from '@agreg/shared';
import { apiFetch } from './client';

/** Registered on the Google OAuth client and in YOUTUBE_REDIRECT_URIS. */
export const YOUTUBE_CALLBACK_PATH = '/youtube/callback';

export function startConnect(): Promise<StartConnectResponse> {
  const body: StartConnectRequest = {
    redirectUri: `${window.location.origin}${YOUTUBE_CALLBACK_PATH}`
  };
  return apiFetch<StartConnectResponse>('/youtube/connect', {
    method: 'POST',
    body
  });
}

export function finishConnect(
  code: string,
  state: string
): Promise<YouTubeConnection> {
  const body: CompleteConnectRequest = { code, state };
  return apiFetch<YouTubeConnection>('/youtube/callback', {
    method: 'POST',
    body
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

/** The followed channels saved by the last sync. */
export function listSubscriptions(
  signal?: AbortSignal
): Promise<YouTubeSubscriptionsResponse> {
  return apiFetch<YouTubeSubscriptionsResponse>(
    '/youtube/subscriptions',
    signal ? { signal } : {}
  );
}

/** Queues a sync of the user's subscriptions. 409 when one is running. */
export function requestSync(): Promise<SyncRunResponse> {
  return apiFetch<SyncRunResponse>('/youtube/sync', { method: 'POST' });
}

export function getSyncStatus(signal?: AbortSignal): Promise<SyncRunResponse> {
  return apiFetch<SyncRunResponse>('/youtube/sync', signal ? { signal } : {});
}
