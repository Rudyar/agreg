// Disconnect: revoke at Google and forget the connection. Follows and feed
// stay as they are: the sync after the next connect makes them match that
// account (same account: nothing changes; other account: the diff).
import { decrypt } from '../../../common/crypto';
import type { YouTubeConfig } from '../../config';
import { revokeToken } from '../../infrastructure/google-oauth';
import {
  deleteConnection,
  getConnection
} from '../infrastructure/connection-repository';
import { tokenKey } from '../infrastructure/google-credentials';

/** Revokes at Google, then forgets the connection. */
export async function disconnect(
  config: YouTubeConfig,
  userId: string
): Promise<void> {
  const connection = await getConnection(config.tableName, userId);
  if (connection?.refreshTokenCiphertext) {
    try {
      const refreshToken = decrypt(
        connection.refreshTokenCiphertext,
        await tokenKey(config)
      );
      await revokeToken(refreshToken);
    } catch (error) {
      // Still delete: the user asked to disconnect, and can revoke on Google.
      console.warn('youtube revoke failed', {
        userId,
        error: error instanceof Error ? error.message : 'unknown'
      });
    }
  }
  await deleteConnection(config.tableName, userId);
}
