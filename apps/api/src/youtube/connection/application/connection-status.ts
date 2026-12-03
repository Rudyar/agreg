import type { YouTubeConnection } from '@agreg/shared';
import type { YouTubeConfig } from '../../config';
import { getConnection } from '../infrastructure/connection-repository';

/** The status the UI shows. */
export async function getConnectionStatus(
  config: YouTubeConfig,
  userId: string
): Promise<YouTubeConnection> {
  const connection = await getConnection(config.tableName, userId);
  return connection
    ? { status: connection.status, channelTitle: connection.channelTitle }
    : { status: 'not_connected' };
}
