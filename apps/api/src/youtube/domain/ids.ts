// The shape of YouTube ids. Anything from outside (a push, a URL) is
// checked against these before it reaches a queue or a key.
import { z } from 'zod';

/** A video id: 11 characters of letters, digits, - and _. */
export const VideoId = z.string().regex(/^[A-Za-z0-9_-]{11}$/);

/** A channel id: UC followed by 22 characters of letters, digits, - and _. */
export const ChannelId = z.string().regex(/^UC[A-Za-z0-9_-]{22}$/);
