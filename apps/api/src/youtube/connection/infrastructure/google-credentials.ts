// Secrets read from SSM: the Google client secret and the key that
// encrypts refresh tokens. Cached per container by getSecureParameter.
import { parseKey } from '../../../common/crypto';
import { getSecureParameter } from '../../../common/infrastructure/ssm';
import type { GoogleAuthConfig } from '../../config';
import type { GoogleClient } from '../../infrastructure/google-oauth';

export async function googleClient(
  config: GoogleAuthConfig
): Promise<GoogleClient> {
  return {
    clientId: config.clientId,
    clientSecret: await getSecureParameter(config.clientSecretParam)
  };
}

export async function tokenKey(config: GoogleAuthConfig) {
  return parseKey(await getSecureParameter(config.tokenKeyParam));
}
