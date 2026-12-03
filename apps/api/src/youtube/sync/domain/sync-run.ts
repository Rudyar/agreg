// A sync run: the lock that stops two syncs at once, and the status the
// Sync button polls.
import type { SyncRunResponse, SyncStatus } from '@agreg/shared';

/** A run that has not ended after this long is considered dead. */
export const LOCK_MINUTES = 15;

export type SyncError = 'reconnect' | 'quota';

export type SyncRun = {
  status: Exclude<SyncStatus, 'idle'>;
  lockExpiresAt?: string;
  finishedAt?: string;
  error?: string;
};

/**
 * What the browser sees. A run still active after its lock expired is
 * reported as failed: the worker gave up (the message is in the DLQ). Pure.
 */
export function toSyncRunResponse(
  run: SyncRun | null,
  now: Date
): SyncRunResponse {
  if (!run) return { status: 'idle' };
  const active = run.status === 'queued' || run.status === 'running';
  if (active && run.lockExpiresAt && run.lockExpiresAt < now.toISOString()) {
    return { status: 'failed', error: 'timeout' };
  }
  return {
    status: run.status,
    ...(run.finishedAt ? { finishedAt: run.finishedAt } : {}),
    ...(run.error ? { error: run.error } : {})
  };
}
