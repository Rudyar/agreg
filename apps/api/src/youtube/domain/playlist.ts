import type { CollectionPrivacy } from '@agreg/shared';

/** One playlist of the user's own channel, as YouTube lists it. */
export type Playlist = {
  id: string;
  title: string;
  thumbnailUrl?: string;
  privacy: CollectionPrivacy;
};

/** One page of a playlist's entries. */
export type PlaylistEntriesPage = {
  /** Ids of the videos YouTube still shows, in playlist order. */
  videoIds: string[];
  /** Private or deleted videos of others: listed, but with no owner. */
  hidden: number;
  nextPageToken: string | null;
};
