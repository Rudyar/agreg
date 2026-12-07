import { useCallback, useEffect, useRef, useState } from 'react';
import type { Collection, FeedItem } from '@agreg/shared';
import { ApiError, SessionExpiredError, isAbortError } from '@/api/errors';
import { getCollectionItems } from '@/api/library';

export type CollectionState =
  | { status: 'loading' }
  | { status: 'not_found' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      collection: Collection;
      items: FeedItem[];
      nextCursor: string | null;
      loadingMore: boolean;
      moreError: string | null;
    };

/**
 * One collection and its items, page by page. Mount it under a key per
 * collection: another collection starts from a fresh state.
 */
export function useCollection(source: string, externalId: string) {
  const [state, setState] = useState<CollectionState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  // Aborted on unmount and when the collection changes.
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    getCollectionItems(source, externalId, null, controller.signal).then(
      page => {
        if (controller.signal.aborted) return;
        setState({
          status: 'ready',
          collection: page.collection,
          items: page.items,
          nextCursor: page.nextCursor,
          loadingMore: false,
          moreError: null
        });
      },
      (error: unknown) => {
        if (controller.signal.aborted || ignorable(error)) return;
        if (error instanceof ApiError && error.status === 404) {
          setState({ status: 'not_found' });
          return;
        }
        setState({ status: 'error', message: messageOf(error) });
      }
    );
    return () => {
      controller.abort();
    };
  }, [source, externalId, attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt(n => n + 1);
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
      const page = await getCollectionItems(
        source,
        externalId,
        cursor,
        controller.signal
      );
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
  }, [state, source, externalId]);

  return { state, retry, loadMore };
}

/** Aborts and expired sessions are handled elsewhere, not shown here. */
function ignorable(error: unknown) {
  return isAbortError(error) || error instanceof SessionExpiredError;
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong.';
}
