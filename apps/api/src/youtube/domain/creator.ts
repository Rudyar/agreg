// A creator is a YouTube channel someone follows.
import type { HubSubscription } from './hub-subscription';

export type Creator = {
  channelId: string;
  title: string;
  thumbnailUrl?: string;
};

/** A creator row as stored, with what the uploads check needs. */
export type StoredCreator = Creator & {
  /** Last time its latest uploads were read. */
  lastCheckedAt?: string;
  /** Its WebSub subscription at Google's hub, if one was ever asked. */
  hub?: HubSubscription;
};
