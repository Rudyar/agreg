// A library refresh: the status the Refresh button polls. Not a lock: a
// refresh rewrites every collection from scratch, so two at once are
// harmless. It only stops a second click from queueing a second run.
import type { SyncRunResponse, SyncStatus } from '@agreg/shared';

/** A refresh that has not ended after this long is considered dead. */
export const LIBRARY_SYNC_MINUTES = 15;

export type LibrarySyncError = 'reconnect' | 'quota';

export type LibrarySync = {
  status: Exclude<SyncStatus, 'idle'>;
  expiresAt?: string;
  finishedAt?: string;
  error?: string;
};

/**
 * What the browser sees. Still active after it expired means the worker
 * gave up (the message is in the DLQ): reported as failed. Pure.
 */
export function toLibrarySyncResponse(
  run: LibrarySync | null,
  now: Date
): SyncRunResponse {
  if (!run) return { status: 'idle' };
  const active = run.status === 'queued' || run.status === 'running';
  if (active && run.expiresAt && run.expiresAt < now.toISOString()) {
    return { status: 'failed', error: 'timeout' };
  }
  return {
    status: run.status,
    ...(run.finishedAt ? { finishedAt: run.finishedAt } : {}),
    ...(run.error ? { error: run.error } : {})
  };
}
