import { useCallback, useEffect, useState } from 'react';
import type { Collection, SyncRunResponse } from '@agreg/shared';
import { SessionExpiredError, isAbortError } from '@/api/errors';
import * as library from '@/api/library';

const POLL_MS = 2000;

export type LibraryState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      items: Collection[];
      /** When the last refresh ended, if one ever did. */
      syncedAt: string | null;
    };

/**
 * The collections, and the Refresh button: queue a refresh, then poll the
 * list until the refresh ends, which also brings the new list.
 */
export function useLibrary() {
  const [state, setState] = useState<LibraryState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    library.getCollections(controller.signal).then(
      response => {
        if (controller.signal.aborted) return;
        setState(toReady(response.items, response.sync));
        // A refresh may already be running, from the daily job or a click.
        if (isActive(response.sync)) setRefreshing(true);
      },
      (error: unknown) => {
        if (controller.signal.aborted || ignorable(error)) return;
        setState({ status: 'error', message: messageOf(error) });
      }
    );
    return () => {
      controller.abort();
    };
  }, [attempt]);

  useEffect(() => {
    if (!refreshing) return;
    const controller = new AbortController();
    const timer = setInterval(() => {
      library
        .getCollections(controller.signal)
        .then(response => {
          if (controller.signal.aborted || isActive(response.sync)) return;
          setRefreshing(false);
          setState(toReady(response.items, response.sync));
          if (response.sync.status === 'failed') {
            setMessage(failureMessage(response.sync.error));
          }
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted || ignorable(error)) return;
          setRefreshing(false);
          setMessage(messageOf(error));
        });
    }, POLL_MS);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [refreshing]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt(n => n + 1);
  }, []);

  const refresh = useCallback(async () => {
    setMessage(null);
    try {
      await library.requestRefresh();
      setRefreshing(true);
    } catch (error) {
      if (ignorable(error)) return;
      setMessage(messageOf(error));
    }
  }, []);

  return { state, retry, refreshing, message, refresh };
}

function toReady(items: Collection[], sync: SyncRunResponse): LibraryState {
  return { status: 'ready', items, syncedAt: sync.finishedAt ?? null };
}

function isActive(sync: SyncRunResponse) {
  return sync.status === 'queued' || sync.status === 'running';
}

function failureMessage(error: string | undefined) {
  if (error === 'reconnect') return 'YouTube access expired. Reconnect.';
  if (error === 'quota') return 'YouTube daily limit reached. Try tomorrow.';
  return 'Refresh failed. Try again.';
}

/** Aborts and expired sessions are handled elsewhere, not shown here. */
function ignorable(error: unknown) {
  return isAbortError(error) || error instanceof SessionExpiredError;
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong.';
}
