import { useCallback, useEffect, useRef, useState } from 'react';
import type { FeedItem } from '@agreg/shared';
import { getFeed } from '@/api/feed';
import { SessionExpiredError, isAbortError } from '@/api/errors';

export type FeedState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      items: FeedItem[];
      nextCursor: string | null;
      loadingMore: boolean;
      moreError: string | null;
    };

export function useFeed() {
  const [state, setState] = useState<FeedState>({ status: 'loading' });
  // Aborted on unmount, which also happens on sign-out.
  const controllerRef = useRef<AbortController | null>(null);

  const loadFirstPage = useCallback(async (controller: AbortController) => {
    try {
      const page = await getFeed(null, controller.signal);
      if (controller.signal.aborted) return;
      setState({
        status: 'ready',
        items: page.items,
        nextCursor: page.nextCursor,
        loadingMore: false,
        moreError: null
      });
    } catch (error) {
      if (controller.signal.aborted || ignorable(error)) return;
      setState({ status: 'error', message: messageOf(error) });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    void loadFirstPage(controller);
    return () => {
      controller.abort();
    };
  }, [loadFirstPage]);

  const retry = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ status: 'loading' });
    void loadFirstPage(controller);
  }, [loadFirstPage]);

  /**
   * Reloads the first page without the loading skeleton, for new videos
   * arriving after a sync. Errors keep the current list on screen.
   */
  const refresh = useCallback(async () => {
    const controller = controllerRef.current;
    if (!controller) return;
    try {
      const page = await getFeed(null, controller.signal);
      if (controller.signal.aborted) return;
      setState({
        status: 'ready',
        items: page.items,
        nextCursor: page.nextCursor,
        loadingMore: false,
        moreError: null
      });
    } catch {
      // Silent: the next refresh or a manual reload will try again.
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (state.status !== 'ready' || state.loadingMore || !state.nextCursor) {
      return;
    }
    const controller = controllerRef.current;
    if (!controller) return;
    const cursor = state.nextCursor;
    setState({ ...state, loadingMore: true, moreError: null });

    try {
      const page = await getFeed(cursor, controller.signal);
      if (controller.signal.aborted) return;
      setState(current =>
        current.status === 'ready'
          ? {
              ...current,
              items: [...current.items, ...page.items],
              nextCursor: page.nextCursor,
              loadingMore: false
            }
          : current
      );
    } catch (error) {
      if (controller.signal.aborted || ignorable(error)) return;
      setState(current =>
        current.status === 'ready'
          ? { ...current, loadingMore: false, moreError: messageOf(error) }
          : current
      );
    }
  }, [state]);

  return { state, retry, refresh, loadMore };
}

/** Aborts and expired sessions are handled elsewhere, not shown here. */
function ignorable(error: unknown) {
  return isAbortError(error) || error instanceof SessionExpiredError;
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong.';
}
