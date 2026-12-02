export type YouTubeConfig = {
  tableName: string;
  clientId: string;
  clientSecretParam: string;
  tokenKeyParam: string;
  /** Redirect URIs the consent flow accepts, from YOUTUBE_REDIRECT_URIS. */
  redirectUris: string[];
};

let config: YouTubeConfig | undefined;

/** Read from the Lambda environment once per container. */
export function getYouTubeConfig(): YouTubeConfig {
  config ??= readConfig();
  return config;
}

function readConfig(): YouTubeConfig {
  const tableName = process.env['TABLE_NAME'];
  const clientId = process.env['GOOGLE_CLIENT_ID'];
  const clientSecretParam = process.env['GOOGLE_CLIENT_SECRET_PARAM_NAME'];
  const tokenKeyParam = process.env['GOOGLE_TOKEN_KEY_PARAM_NAME'];
  const redirectUris = process.env['YOUTUBE_REDIRECT_URIS'];
  if (
    !tableName ||
    !clientId ||
    !clientSecretParam ||
    !tokenKeyParam ||
    !redirectUris
  ) {
    throw new Error('youtube Lambda environment is incomplete');
  }
  return {
    tableName,
    clientId,
    clientSecretParam,
    tokenKeyParam,
    redirectUris: redirectUris.split(',').map(uri => uri.trim())
  };
}
