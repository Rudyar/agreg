// The events user-sync publishes on the EventBridge bus. The strings are the
// contract with the rules written in CDK (infra/lib/workers-stack.ts): they
// must match character for character, or nothing is delivered and nothing
// fails.
import { z } from 'zod';
import { ChannelId } from './ids';

export const EVENT_SOURCE = 'agreg.youtube';

/** The set of Agreg users following this YouTube channel changed. */
export const CREATOR_FOLLOWERS_CHANGED = 'CreatorFollowersChanged';

/**
 * Why it was published. Only for the logs: hub-jobs reads the truth in
 * DynamoDB and never trusts this.
 * - followed: a user started following it.
 * - unfollowed: a user stopped following it.
 * - repair: still followed, but its hub subscription needs attention.
 */
export const FollowersChange = z.enum(['followed', 'unfollowed', 'repair']);
export type FollowersChange = z.infer<typeof FollowersChange>;

/** The event's detail, and so the body of a hub-jobs message. */
export const CreatorFollowersChanged = z.object({
  channelId: ChannelId,
  change: FollowersChange
});
export type CreatorFollowersChanged = z.infer<typeof CreatorFollowersChanged>;
