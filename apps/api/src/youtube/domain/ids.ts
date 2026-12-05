// The shape of YouTube ids. Anything from outside (a push, a URL) is
// checked against these before it reaches a queue or a key.
import { z } from 'zod';

/** A video id: 11 characters of letters, digits, - and _. */
export const VideoId = z.string().regex(/^[A-Za-z0-9_-]{11}$/);

/** A channel id: UC followed by 22 characters of letters, digits, - and _. */
export const ChannelId = z.string().regex(/^UC[A-Za-z0-9_-]{22}$/);

/**
 * The channel's long-form uploads: its Videos tab, without Shorts or live
 * streams. Not documented by YouTube, but stable for years: UC... becomes
 * UULF... A channel with only Shorts has none (YouTube answers 404).
 */
export function longFormPlaylistId(channelId: string): string {
  return `UULF${channelId.slice(2)}`;
}
