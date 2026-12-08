import type { FeedItem } from '@agreg/shared';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { playerLink } from '@/features/player/usePlayer';
import { WatchProgress } from '@/features/progress/WatchProgress';
import { formatDuration, formatRelative } from '@/lib/format';

/** Same rule as the API: Shorts last 3 minutes at most. */
const SHORTS_MAX_SECONDS = 180;

/** One video in the grid: opens the in-app player. */
export function ItemCard({ item }: { item: FeedItem }) {
  return (
    <article>
      <Link {...playerLink(item.id)} className="grid gap-3">
        <div className="relative overflow-hidden rounded-lg">
          {item.thumbnailUrl ? (
            <img
              src={item.thumbnailUrl}
              alt=""
              loading="lazy"
              className="aspect-video w-full rounded-lg bg-muted object-cover"
            />
          ) : (
            <div className="aspect-video rounded-lg bg-muted" />
          )}
          {item.durationSeconds > 0 &&
            item.durationSeconds <= SHORTS_MAX_SECONDS && (
              <Badge variant="secondary" className="absolute top-2 left-2">
                Short
              </Badge>
            )}
          {item.durationSeconds > 0 && (
            <Badge className="absolute right-2 bottom-2">
              {formatDuration(item.durationSeconds)}
            </Badge>
          )}
          <WatchProgress item={item} />
        </div>
        <h3 className="line-clamp-2 font-medium">{item.title}</h3>
      </Link>
      <p className="mt-1 text-sm text-muted-foreground">
        {item.creatorTitle} · {formatRelative(item.publishedAt)}
      </p>
    </article>
  );
}

export function ItemCardSkeleton() {
  return (
    <div className="grid gap-3">
      <Skeleton className="aspect-video rounded-lg" />
      <Skeleton className="h-4 w-11/12" />
      <Skeleton className="h-3 w-1/2" />
    </div>
  );
}
