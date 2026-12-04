import { useCallback, useEffect, useState } from 'react';
import type { YouTubeSubscription } from '@agreg/shared';
import { SessionExpiredError, isAbortError } from '@/api/errors';
import * as youtube from '@/api/youtube';

export type FollowingState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      items: YouTubeSubscription[];
      /** When the last sync ended, if one ever did. */
      syncedAt: string | null;
    };

/** Followed channels as of the last sync, and when that sync ran. */
export function useFollowing() {
  const [state, setState] = useState<FollowingState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      youtube.listSubscriptions(signal),
      // Only for the "synced 5 minutes ago" line: never fail the page on it.
      youtube.getSyncStatus(signal).catch(() => null)
    ]).then(
      ([subscriptions, sync]) => {
        if (signal.aborted) return;
        setState({
          status: 'ready',
          items: subscriptions.items,
          syncedAt: sync?.finishedAt ?? null
        });
      },
      (error: unknown) => {
        if (signal.aborted || isAbortError(error)) return;
        if (error instanceof SessionExpiredError) return;
        setState({
          status: 'error',
          message:
            error instanceof Error ? error.message : 'Something went wrong.'
        });
      }
    );
    return () => {
      controller.abort();
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt(n => n + 1);
  }, []);

  return { state, retry };
}
