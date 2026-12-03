export type Video = {
  id: string;
  title: string;
  channelId: string;
  channelTitle: string;
  /** ISO 8601, as YouTube sends it. */
  publishedAt: string;
  thumbnailUrl?: string;
  durationSeconds: number;
  /** 'none' for a normal video, 'upcoming' or 'live' otherwise. */
  liveBroadcastContent: string;
};
