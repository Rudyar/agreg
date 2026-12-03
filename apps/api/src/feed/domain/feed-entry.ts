/** One row in one user's feed. */
export type FeedEntry = {
  userId: string;
  itemId: string;
  creatorId: string;
  publishedAt: string;
};
