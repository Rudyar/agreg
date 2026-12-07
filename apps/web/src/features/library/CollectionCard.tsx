import type { Collection } from '@agreg/shared';
import { Lock } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { formatVideoCount } from '@/lib/format';
import { parseId } from '@/sources';

/** One collection in the Library grid: opens its page. */
export function CollectionCard({ collection }: { collection: Collection }) {
  const parsed = parseId(collection.id);
  if (!parsed) return null;

  return (
    <article>
      <Link
        to={`/library/${parsed.source}/${encodeURIComponent(parsed.externalId)}`}
        className="grid gap-3"
      >
        <div className="relative">
          {collection.thumbnailUrl ? (
            <img
              src={collection.thumbnailUrl}
              alt=""
              loading="lazy"
              className="aspect-video w-full rounded-lg bg-muted object-cover"
            />
          ) : (
            <div className="aspect-video rounded-lg bg-muted" />
          )}
          <Badge className="absolute right-2 bottom-2">
            {formatVideoCount(collection.itemCount)}
          </Badge>
          {collection.privacy === 'private' && (
            <Badge variant="secondary" className="absolute top-2 left-2">
              <Lock />
              Private
            </Badge>
          )}
        </div>
        <h3 className="line-clamp-2 font-medium">{collection.title}</h3>
      </Link>
    </article>
  );
}

export function CollectionCardSkeleton() {
  return (
    <div className="grid gap-3">
      <Skeleton className="aspect-video rounded-lg" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}
