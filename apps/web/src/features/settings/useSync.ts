import { useCallback, useEffect, useState } from 'react';
import type { SyncRunResponse } from '@agreg/shared';
import { ApiError, SessionExpiredError, isAbortError } from '@/api/errors';
import * as youtube from '@/api/youtube';

const POLL_MS = 2000;

/**
 * The Sync now button of Settings: queue a sync, then poll its status until
 * it ends. The WebSub webhook and the daily job keep the feed current; this
 * is for forcing it, after following a channel for example.
 */
export function useSync() {
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  // A sync may already be running, for example right after a connect.
  useEffect(() => {
    const controller = new AbortController();
    youtube
      .getSyncStatus(controller.signal)
      .then(result => {
        if (isActive(result)) setRunning(true);
      })
      .catch(() => {
        // Only a hint: the button still works.
      });
    return () => {
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const controller = new AbortController();
    const timer = setInterval(() => {
      youtube
        .getSyncStatus(controller.signal)
        .then(result => {
          if (controller.signal.aborted || isActive(result)) return;
          setRunning(false);
          if (result.status === 'done') {
            setMessage(null);
            setDone(true);
          } else if (result.status === 'failed') {
            setMessage(failureMessage(result.error));
          }
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted || ignorable(error)) return;
          setRunning(false);
          setMessage(messageOf(error));
        });
    }, POLL_MS);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [running]);

  const start = useCallback(async () => {
    setMessage(null);
    setDone(false);
    try {
      await youtube.requestSync();
      setRunning(true);
    } catch (error) {
      if (ignorable(error)) return;
      // 409 is also "already running": then just follow that run.
      if (error instanceof ApiError && error.status === 409) {
        const current = await youtube.getSyncStatus().catch(() => null);
        if (current && isActive(current)) {
          setRunning(true);
          return;
        }
      }
      setMessage(messageOf(error));
    }
  }, []);

  return { running, done, message, start };
}

function isActive(result: SyncRunResponse) {
  return result.status === 'queued' || result.status === 'running';
}

function failureMessage(error: string | undefined) {
  if (error === 'reconnect') return 'YouTube access expired. Reconnect.';
  if (error === 'quota') return 'YouTube daily limit reached. Try tomorrow.';
  return 'Sync failed. Try again.';
}

/** Aborts and expired sessions are handled elsewhere, not shown here. */
function ignorable(error: unknown) {
  return isAbortError(error) || error instanceof SessionExpiredError;
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong.';
}
