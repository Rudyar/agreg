import { z } from 'zod';
import { readEnv } from '../common/env';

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

/** The user-sync worker: subscriptions, then the latest uploads. */
export type UserSyncConfig = GoogleAuthConfig & {
  apiKeyParam: string;
  videoDetailsQueueUrl: string;
  /** A channel is checked for new uploads at most this often. */
  recheckMinutes: number;
};

/** The video-details worker: public video data only, no user. */
export type VideoDetailsConfig = {
  tableName: string;
  apiKeyParam: string;
};

/** The public webhook: the signing secret and the queue it feeds. */
export type WebhookConfig = {
  secretParam: string;
  videoDetailsQueueUrl: string;
};

const Required = z.string().min(1);

const GoogleAuthEnv = z.object({
  TABLE_NAME: Required,
  GOOGLE_CLIENT_ID: Required,
  GOOGLE_CLIENT_SECRET_PARAM_NAME: Required,
  GOOGLE_TOKEN_KEY_PARAM_NAME: Required
});

const YouTubeEnv = GoogleAuthEnv.extend({
  /** Comma-separated. */
  YOUTUBE_REDIRECT_URIS: Required,
  USER_SYNC_QUEUE_URL: Required
});

const UserSyncEnv = GoogleAuthEnv.extend({
  YOUTUBE_API_KEY_PARAM_NAME: Required,
  VIDEO_DETAILS_QUEUE_URL: Required,
  CREATOR_RECHECK_MINUTES: z.coerce.number().positive()
});

const VideoDetailsEnv = z.object({
  TABLE_NAME: Required,
  YOUTUBE_API_KEY_PARAM_NAME: Required
});

const WebhookEnv = z.object({
  WEBHOOK_SECRET_PARAM_NAME: Required,
  VIDEO_DETAILS_QUEUE_URL: Required
});

let youtubeConfig: YouTubeConfig | undefined;
let userSyncConfig: UserSyncConfig | undefined;
let videoDetailsConfig: VideoDetailsConfig | undefined;
let webhookConfig: WebhookConfig | undefined;

/** Read from the Lambda environment once per container. */
export function getYouTubeConfig(): YouTubeConfig {
  if (!youtubeConfig) {
    const env = readEnv(YouTubeEnv);
    youtubeConfig = {
      ...toGoogleAuthConfig(env),
      redirectUris: env.YOUTUBE_REDIRECT_URIS.split(',').map(uri => uri.trim()),
      userSyncQueueUrl: env.USER_SYNC_QUEUE_URL
    };
  }
  return youtubeConfig;
}

export function getUserSyncConfig(): UserSyncConfig {
  if (!userSyncConfig) {
    const env = readEnv(UserSyncEnv);
    userSyncConfig = {
      ...toGoogleAuthConfig(env),
      apiKeyParam: env.YOUTUBE_API_KEY_PARAM_NAME,
      videoDetailsQueueUrl: env.VIDEO_DETAILS_QUEUE_URL,
      recheckMinutes: env.CREATOR_RECHECK_MINUTES
    };
  }
  return userSyncConfig;
}

export function getVideoDetailsConfig(): VideoDetailsConfig {
  if (!videoDetailsConfig) {
    const env = readEnv(VideoDetailsEnv);
    videoDetailsConfig = {
      tableName: env.TABLE_NAME,
      apiKeyParam: env.YOUTUBE_API_KEY_PARAM_NAME
    };
  }
  return videoDetailsConfig;
}

export function getWebhookConfig(): WebhookConfig {
  if (!webhookConfig) {
    const env = readEnv(WebhookEnv);
    webhookConfig = {
      secretParam: env.WEBHOOK_SECRET_PARAM_NAME,
      videoDetailsQueueUrl: env.VIDEO_DETAILS_QUEUE_URL
    };
  }
  return webhookConfig;
}

function toGoogleAuthConfig(
  env: z.infer<typeof GoogleAuthEnv>
): GoogleAuthConfig {
  return {
    tableName: env.TABLE_NAME,
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecretParam: env.GOOGLE_CLIENT_SECRET_PARAM_NAME,
    tokenKeyParam: env.GOOGLE_TOKEN_KEY_PARAM_NAME
  };
}
