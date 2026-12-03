// The one way to act as the user at Google: used by the consent flow's
// callers and by the sync worker.
import { decrypt } from '../../../common/crypto';
import type { GoogleAuthConfig } from '../../config';
import { NotConnectedError, ReconnectRequiredError } from '../../domain/errors';
import {
  GoogleAuthRevokedError,
  refreshAccessToken
} from '../../infrastructure/google-oauth';
import {
  getConnection,
  markNeedsReconnect
} from '../infrastructure/connection-repository';
import { googleClient, tokenKey } from '../infrastructure/google-credentials';

/**
 * A fresh Google access token for this user, from the stored refresh token.
 * Flags the connection when Google no longer accepts that token.
 */
export async function getAccessToken(
  config: GoogleAuthConfig,
  userId: string
): Promise<string> {
  const connection = await getConnection(config.tableName, userId);
  if (!connection) throw new NotConnectedError();
  if (!connection.refreshTokenCiphertext) throw new ReconnectRequiredError();

  const refreshToken = decrypt(
    connection.refreshTokenCiphertext,
    await tokenKey(config)
  );
  try {
    return await refreshAccessToken(await googleClient(config), refreshToken);
  } catch (error) {
    if (error instanceof GoogleAuthRevokedError) {
      await markNeedsReconnect(config.tableName, userId);
      throw new ReconnectRequiredError();
    }
    throw error;
  }
}
