import type { StoredCreator } from '../../domain/creator';
import {
  CREATOR_FOLLOWERS_CHANGED,
  EVENT_SOURCE,
  type CreatorFollowersChanged
} from '../../domain/events';
import { needsHubRepair } from '../../domain/hub-subscription';

/**
 * The CreatorFollowersChanged events a sync publishes, each channel once:
 * - followed: this user started following it,
 * - unfollowed: this user stopped,
 * - repair: still followed, but its hub subscription needs attention
 *   (never asked, not confirmed after an hour, lease ending, denied...).
 * Pure.
 */
export function selectChannelEvents(input: {
  added: readonly string[];
  gone: readonly string[];
  /** The creator rows of every channel the user still follows. */
  followed: readonly Pick<StoredCreator, 'channelId' | 'hub'>[];
  now: Date;
}): {
  source: string;
  detailType: string;
  detail: CreatorFollowersChanged;
}[] {
  const changes = new Map<string, CreatorFollowersChanged['change']>();
  for (const channelId of input.gone) changes.set(channelId, 'unfollowed');
  for (const channelId of input.added) changes.set(channelId, 'followed');
  for (const creator of input.followed) {
    if (
      !changes.has(creator.channelId) &&
      needsHubRepair(creator.hub, input.now)
    ) {
      changes.set(creator.channelId, 'repair');
    }
  }
  return [...changes].map(([channelId, change]) => ({
    source: EVENT_SOURCE,
    detailType: CREATOR_FOLLOWERS_CHANGED,
    detail: { channelId, change }
  }));
}
