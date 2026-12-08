import type { FeedItem } from '@agreg/shared';
import { Progress } from '@/components/ui/progress';
import { progressPercent } from './progress';
import { useItemProgress } from './progressStore';

/** Red bar under a thumbnail: how much of the item the user watched. */
export function WatchProgress({ item }: { item: FeedItem }) {
  const progress = useItemProgress(item);
  const percent = progressPercent(progress, item.durationSeconds);
  if (percent === null) return null;

  return (
    <Progress
      value={percent}
      aria-label={progress?.watched ? 'Watched' : `${percent}% watched`}
      className="absolute inset-x-0 bottom-0 h-1 rounded-none bg-black/40 *:data-[slot=progress-indicator]:bg-progress"
    />
  );
}
