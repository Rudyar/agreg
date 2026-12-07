// The Refresh button of the Library: queue a playlists sync.
import type { SyncRunResponse } from '@agreg/shared';
import { sendJson } from '../../common/infrastructure/sqs';
import { getConnection } from '../../youtube/connection/infrastructure/connection-repository';
import type { PlaylistsSyncMessage } from '../../youtube/domain/queue-messages';
import type { LibraryConfig } from '../config';
import {
  SourceNeedsReconnectError,
  SourceNotConnectedError
} from '../domain/errors';
import { toLibrarySyncResponse } from '../domain/library-sync';
import {
  forgetLibrarySync,
  getLibrarySync,
  queueLibrarySync
} from '../infrastructure/library-sync-repository';

/**
 * Queues a refresh, or answers the one already queued or running: a second
 * click never sends a second message.
 */
export async function requestRefresh(
  config: LibraryConfig,
  userId: string
): Promise<SyncRunResponse> {
  const table = config.tableName;
  const connection = await getConnection(table, userId);
  if (!connection) throw new SourceNotConnectedError();
  if (connection.status === 'needs_reconnect') {
    throw new SourceNeedsReconnectError();
  }

  if (!(await queueLibrarySync(table, userId))) {
    return toLibrarySyncResponse(
      await getLibrarySync(table, userId),
      new Date()
    );
  }
  try {
    const message: PlaylistsSyncMessage = { userId };
    await sendJson(config.playlistsSyncQueueUrl, message);
  } catch (error) {
    // No message, no worker to end the run: the next click must work.
    await forgetLibrarySync(table, userId);
    throw error;
  }
  return { status: 'queued' };
}
