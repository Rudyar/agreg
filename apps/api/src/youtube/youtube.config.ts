/** What any Lambda that calls Google as the user needs. */
export type GoogleAuthConfig = {
  tableName: string;
  clientId: string;
  clientSecretParam: string;
  tokenKeyParam: string;
};

/** The youtube API Lambda: Google access plus the consent flow and sync. */
export type YouTubeConfig = GoogleAuthConfig & {
  /** Redirect URIs the consent flow accepts, from YOUTUBE_REDIRECT_URIS. */
  redirectUris: string[];
  userSyncQueueUrl: string;
};

let youtubeConfig: YouTubeConfig | undefined;
let googleAuthConfig: GoogleAuthConfig | undefined;

/** Read from the Lambda environment once per container. */
export function getYouTubeConfig(): YouTubeConfig {
  youtubeConfig ??= {
    ...readGoogleAuthConfig(),
    redirectUris: required('YOUTUBE_REDIRECT_URIS')
      .split(',')
      .map(uri => uri.trim()),
    userSyncQueueUrl: required('USER_SYNC_QUEUE_URL')
  };
  return youtubeConfig;
}

/** For the sync worker, which never runs the consent flow. */
export function getGoogleAuthConfig(): GoogleAuthConfig {
  googleAuthConfig ??= readGoogleAuthConfig();
  return googleAuthConfig;
}

function readGoogleAuthConfig(): GoogleAuthConfig {
  return {
    tableName: required('TABLE_NAME'),
    clientId: required('GOOGLE_CLIENT_ID'),
    clientSecretParam: required('GOOGLE_CLIENT_SECRET_PARAM_NAME'),
    tokenKeyParam: required('GOOGLE_TOKEN_KEY_PARAM_NAME')
  };
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}
