// A follow: a user subscribed to a creator on YouTube.

export type StoredFollow = {
  channelId: string;
  /** Its last uploads were loaded into the user's feed (backfilledAt set). */
  backfilled: boolean;
};
