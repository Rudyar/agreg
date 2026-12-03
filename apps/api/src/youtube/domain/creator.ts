// A creator is a YouTube channel someone follows.

export type Creator = {
  channelId: string;
  title: string;
  thumbnailUrl?: string;
};

/** A creator row as stored, with what the uploads check needs. */
export type StoredCreator = Creator & {
  uploadsPlaylistId?: string;
  /** Last time its latest uploads were read. */
  lastCheckedAt?: string;
};
