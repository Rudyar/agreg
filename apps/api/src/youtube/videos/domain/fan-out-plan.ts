export type VideoState = { itemId: string; fanOutDone: boolean };

export type FanOutStep = {
  itemId: string;
  /** Give it to every follower of the channel. */
  toFollowers: boolean;
  /** Users who get it in any case (the backfill user). */
  extraUserIds: string[];
};

/**
 * Who gets a feed row for each video. Pure, so every case is tested.
 * - fan-out not done (new Item, or a run that crashed midway): every
 *   follower, plus the backfill user.
 * - fan-out done: only the backfill user, if there is one; else nothing.
 */
export function planVideoBatch(
  videos: VideoState[],
  backfillUserId?: string
): FanOutStep[] {
  const extraUserIds = backfillUserId ? [backfillUserId] : [];
  return videos.flatMap((video): FanOutStep[] => {
    if (!video.fanOutDone) {
      return [{ itemId: video.itemId, toFollowers: true, extraUserIds }];
    }
    if (backfillUserId) {
      return [{ itemId: video.itemId, toFollowers: false, extraUserIds }];
    }
    return [];
  });
}
