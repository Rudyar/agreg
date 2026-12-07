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
  /** The EventBridge bus it publishes CreatorFollowersChanged on. */
  eventBusName: string;
};

/** The video-details worker: public video data only, no user. */
export type VideoDetailsConfig = {
  tableName: string;
  apiKeyParam: string;
};

/**
 * The public webhook: the signing secret, the queue it feeds, and the table
 * where hub verifications are recorded.
 */
export type WebhookConfig = {
  tableName: string;
  secretParam: string;
  videoDetailsQueueUrl: string;
};

/** The hub-jobs worker: subscribes and unsubscribes channels at the hub. */
export type HubJobsConfig = {
  tableName: string;
  /** hub.secret, the same one the webhook checks pushes with. */
  secretParam: string;
  /** hub.callback, the webhook URL, written to SSM by ApiStack. */
  webhookUrlParam: string;
};

/** The daily schedule job: lists connected users, queues their syncs. */
export type ScheduleConfig = {
  tableName: string;
  /** The EventBridge bus it publishes UserSyncDue on. */
  eventBusName: string;
};

/** The playlists-sync worker: the user's playlists, as the user. */
export type PlaylistsSyncConfig = GoogleAuthConfig;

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
  CREATOR_RECHECK_MINUTES: z.coerce.number().positive(),
  EVENT_BUS_NAME: Required
});

const VideoDetailsEnv = z.object({
  TABLE_NAME: Required,
  YOUTUBE_API_KEY_PARAM_NAME: Required
});

const WebhookEnv = z.object({
  TABLE_NAME: Required,
  WEBHOOK_SECRET_PARAM_NAME: Required,
  VIDEO_DETAILS_QUEUE_URL: Required
});

const HubJobsEnv = z.object({
  TABLE_NAME: Required,
  WEBHOOK_SECRET_PARAM_NAME: Required,
  WEBHOOK_URL_PARAM_NAME: Required
});

const ScheduleEnv = z.object({
  TABLE_NAME: Required,
  EVENT_BUS_NAME: Required
});

let youtubeConfig: YouTubeConfig | undefined;
let userSyncConfig: UserSyncConfig | undefined;
let videoDetailsConfig: VideoDetailsConfig | undefined;
let webhookConfig: WebhookConfig | undefined;
let hubJobsConfig: HubJobsConfig | undefined;
let scheduleConfig: ScheduleConfig | undefined;
let playlistsSyncConfig: PlaylistsSyncConfig | undefined;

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
      recheckMinutes: env.CREATOR_RECHECK_MINUTES,
      eventBusName: env.EVENT_BUS_NAME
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
      tableName: env.TABLE_NAME,
      secretParam: env.WEBHOOK_SECRET_PARAM_NAME,
      videoDetailsQueueUrl: env.VIDEO_DETAILS_QUEUE_URL
    };
  }
  return webhookConfig;
}

export function getHubJobsConfig(): HubJobsConfig {
  if (!hubJobsConfig) {
    const env = readEnv(HubJobsEnv);
    hubJobsConfig = {
      tableName: env.TABLE_NAME,
      secretParam: env.WEBHOOK_SECRET_PARAM_NAME,
      webhookUrlParam: env.WEBHOOK_URL_PARAM_NAME
    };
  }
  return hubJobsConfig;
}

export function getScheduleConfig(): ScheduleConfig {
  if (!scheduleConfig) {
    const env = readEnv(ScheduleEnv);
    scheduleConfig = {
      tableName: env.TABLE_NAME,
      eventBusName: env.EVENT_BUS_NAME
    };
  }
  return scheduleConfig;
}

export function getPlaylistsSyncConfig(): PlaylistsSyncConfig {
  playlistsSyncConfig ??= toGoogleAuthConfig(readEnv(GoogleAuthEnv));
  return playlistsSyncConfig;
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
