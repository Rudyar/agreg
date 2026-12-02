import { useCallback, useEffect, useState } from 'react';
import type { YouTubeConnection, YouTubeSubscription } from '@agreg/shared';
import { ApiError, SessionExpiredError, isAbortError } from '@/api/errors';
import * as youtube from '@/api/youtube';

export type ConnectionState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; connection: YouTubeConnection };

export type SubscriptionsState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      items: YouTubeSubscription[];
      nextPageToken: string | null;
      loadingMore: boolean;
    };

export function useYouTubeConnection() {
  const [connection, setConnection] = useState<ConnectionState>({
    status: 'loading'
  });
  const [subscriptions, setSubscriptions] = useState<SubscriptionsState>({
    status: 'idle'
  });
  // Connect or disconnect in flight, and the error it ended with.
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetchConnection(controller.signal).then(next => {
      if (next) setConnection(next);
    });
    return () => {
      controller.abort();
    };
  }, []);

  const reload = useCallback(() => {
    setConnection({ status: 'loading' });
    void fetchConnection().then(next => {
      if (next) setConnection(next);
    });
  }, []);

  /** Leaves the app for Google's consent screen. */
  const connect = useCallback(async () => {
    setBusy(true);
    setActionError(null);
    try {
      const { authUrl } = await youtube.startConnect();
      window.location.assign(authUrl);
    } catch (error) {
      setBusy(false);
      if (!ignorable(error)) setActionError(messageOf(error));
    }
  }, []);

  const disconnect = useCallback(async () => {
    setBusy(true);
    setActionError(null);
    try {
      await youtube.disconnect();
      setSubscriptions({ status: 'idle' });
      setConnection({
        status: 'ready',
        connection: { status: 'not_connected' }
      });
    } catch (error) {
      if (!ignorable(error)) setActionError(messageOf(error));
    } finally {
      setBusy(false);
    }
  }, []);

  /** First page, or the next one when `more` is true. */
  const loadSubscriptions = useCallback(
    async (more = false) => {
      const pageToken =
        more && subscriptions.status === 'ready'
          ? subscriptions.nextPageToken
          : null;
      if (more && !pageToken) return;

      setSubscriptions(current =>
        more && current.status === 'ready'
          ? { ...current, loadingMore: true }
          : { status: 'loading' }
      );
      try {
        const page = await youtube.listSubscriptions(pageToken);
        setSubscriptions(current => ({
          status: 'ready',
          items:
            more && current.status === 'ready'
              ? [...current.items, ...page.items]
              : page.items,
          nextPageToken: page.nextPageToken,
          loadingMore: false
        }));
      } catch (error) {
        if (ignorable(error)) return;
        // 409: not connected or access expired. Reload the status to show it.
        if (error instanceof ApiError && error.status === 409) {
          setSubscriptions({ status: 'idle' });
          reload();
          return;
        }
        setSubscriptions({ status: 'error', message: messageOf(error) });
      }
    },
    [subscriptions, reload]
  );

  return {
    connection,
    subscriptions,
    busy,
    actionError,
    retry: reload,
    connect,
    disconnect,
    loadSubscriptions
  };
}

/** The next connection state, or null when there is nothing to show. */
async function fetchConnection(
  signal?: AbortSignal
): Promise<ConnectionState | null> {
  try {
    const connection = await youtube.getConnection(signal);
    return signal?.aborted ? null : { status: 'ready', connection };
  } catch (error) {
    if (signal?.aborted || ignorable(error)) return null;
    return { status: 'error', message: messageOf(error) };
  }
}

/** Aborts and expired sessions are handled elsewhere, not shown here. */
function ignorable(error: unknown) {
  return isAbortError(error) || error instanceof SessionExpiredError;
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong.';
}
