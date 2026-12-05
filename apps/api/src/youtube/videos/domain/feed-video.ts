import type { Video } from '../../domain/video';

/**
 * Shorts last up to 3 minutes (since October 2024). The API has no Shorts
 * flag, so anything this short is treated as one, even a horizontal video.
 */
export const SHORTS_MAX_SECONDS = 180;

/**
 * Whether a video goes in the feed. Pure.
 * - Upcoming and live videos have no final duration: they come back later.
 * - Shorts never do. This is what filters the webhook, which only sends
 *   ids; the sync already reads the long-form playlist.
 */
export function belongsInFeed(
  video: Pick<Video, 'liveBroadcastContent' | 'durationSeconds'>
): boolean {
  return (
    video.liveBroadcastContent === 'none' &&
    video.durationSeconds > SHORTS_MAX_SECONDS
  );
}
