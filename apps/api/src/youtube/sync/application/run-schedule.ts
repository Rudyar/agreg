// The daily job: queue a sync for every connected user. user-sync then does
// the real work, including the hub lease repair of step 11.
import { chunk, inChunks } from '../../../common/async';
import { publishEvents } from '../../../common/infrastructure/events';
import type { ScheduleConfig } from '../../config';
import { JOB_SOURCE, USER_SYNC_DUE } from '../../domain/events';
import type { UserSyncMessage } from '../../domain/queue-messages';
import { listConnectedUsers } from '../infrastructure/connected-users-repository';
import {
  releaseSyncRun,
  startSyncRun
} from '../infrastructure/sync-run-repository';

/** Locks taken, and events published, at the same time. */
const PARALLEL = 10;

export type ScheduleResult = {
  connected: number;
  syncsQueued: number;
  /** A sync was already queued or running: that one is enough. */
  skippedRunning: number;
  /** Lock or publish failed. The job throws, Lambda retries it. */
  failed: number;
};

/**
 * Takes each user's sync lock (the same one as the Sync button), then
 * publishes one UserSyncDue per lock taken. A user whose event could not be
 * published gets the lock back, so a retry can queue them again. Running the
 * job twice is harmless: users still queued hold the lock and are skipped.
 */
export async function runSchedule(
  config: ScheduleConfig
): Promise<ScheduleResult> {
  const userIds = await listConnectedUsers(config.tableName);

  const locked: string[] = [];
  let skippedRunning = 0;
  let failed = 0;
  await inChunks(userIds, PARALLEL, async userId => {
    try {
      if (await startSyncRun(config.tableName, userId)) locked.push(userId);
      else skippedRunning++;
    } catch (error) {
      failed++;
      logFailure('could not take sync lock', [userId], error);
    }
  });

  let syncsQueued = 0;
  for (const group of chunk(locked, PARALLEL)) {
    try {
      await publishEvents(config.eventBusName, group.map(userSyncDue));
      syncsQueued += group.length;
    } catch (error) {
      failed += group.length;
      logFailure('could not publish UserSyncDue', group, error);
      // Best effort: a lock not given back expires on its own in 15 min.
      await inChunks(group, PARALLEL, userId =>
        releaseSyncRun(config.tableName, userId).catch(
          (releaseError: unknown) => {
            logFailure('could not release sync lock', [userId], releaseError);
          }
        )
      );
    }
  }

  const result = {
    connected: userIds.length,
    syncsQueued,
    skippedRunning,
    failed
  };
  console.info('daily sync queued', result);
  if (failed > 0) {
    throw new Error(`daily sync: ${failed} users could not be queued`);
  }
  return result;
}

function userSyncDue(userId: string) {
  const detail: UserSyncMessage = { userId };
  return { source: JOB_SOURCE, detailType: USER_SYNC_DUE, detail };
}

function logFailure(message: string, userIds: string[], error: unknown) {
  console.error(message, {
    userIds,
    error:
      error instanceof Error ? `${error.name}: ${error.message}` : 'unknown'
  });
}
