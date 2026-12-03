// The Sync button (request + status), and the sync that connect and
// disconnect start on their own.
import type { SyncRunResponse } from '@agreg/shared';
import { sendJson } from '../../../common/infrastructure/sqs';
import type { YouTubeConfig } from '../../config';
import {
  NotConnectedError,
  ReconnectRequiredError,
  SyncAlreadyRunningError
} from '../../domain/errors';
import type { UserSyncMessage } from '../../domain/queue-messages';
import { getConnection } from '../../connection/infrastructure/connection-repository';
import { toSyncRunResponse } from '../domain/sync-run';
import {
  getSyncRun,
  releaseSyncRun,
  startSyncRun
} from '../infrastructure/sync-run-repository';

/** The Sync button: queue a user-sync, unless one is already running. */
export async function requestSync(
  config: YouTubeConfig,
  userId: string
): Promise<SyncRunResponse> {
  const connection = await getConnection(config.tableName, userId);
  if (!connection) throw new NotConnectedError();
  if (connection.status === 'needs_reconnect') {
    throw new ReconnectRequiredError();
  }

  if (!(await startSyncRun(config.tableName, userId))) {
    throw new SyncAlreadyRunningError();
  }
  try {
    await sendSyncMessage(config, userId);
  } catch (error) {
    // No message, no worker to end the run: free the lock right away.
    await releaseSyncRun(config.tableName, userId);
    throw error;
  }
  return { status: 'queued' };
}

/** What the browser polls while the Sync button spins. */
export async function getSyncStatus(
  config: YouTubeConfig,
  userId: string
): Promise<SyncRunResponse> {
  return toSyncRunResponse(
    await getSyncRun(config.tableName, userId),
    new Date()
  );
}

export /**
 * Connect and disconnect always resync, even over a running sync. A failure
 * is only logged: the connect itself worked, and the Sync button remains.
 */
async function forceUserSync(config: YouTubeConfig, userId: string) {
  try {
    await startSyncRun(config.tableName, userId, { force: true });
    await sendSyncMessage(config, userId);
  } catch (error) {
    console.warn('could not queue user sync', {
      userId,
      error: error instanceof Error ? error.message : 'unknown'
    });
  }
}

function sendSyncMessage(config: YouTubeConfig, userId: string) {
  const message: UserSyncMessage = { userId };
  return sendJson(config.userSyncQueueUrl, message);
}
