import { ArrowLeft, CircleAlert, ExternalLink, Lock } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { GRID } from '@/features/feed/grid';
import { ItemCard, ItemCardSkeleton } from '@/features/feed/ItemCard';
import { LoadMore } from '@/features/feed/LoadMore';
import { PlayerDialog } from '@/features/player/PlayerDialog';
import { formatVideoCount } from '@/lib/format';
import { parseId, sourceOf } from '@/sources';
import { useCollection } from './useCollection';

/** /library/:source/:externalId, one playlist. */
export function CollectionPage() {
  const { source = '', externalId = '' } = useParams();
  // A fresh state for every collection, not the last one's videos.
  return (
    <Collection
      key={`${source}#${externalId}`}
      source={source}
      externalId={externalId}
    />
  );
}

function Collection({
  source,
  externalId
}: {
  source: string;
  externalId: string;
}) {
  const { state, retry, loadMore } = useCollection(source, externalId);
  const parsed = parseId(`${source}#${externalId}`);
  const sourceInfo = parsed ? sourceOf(parsed.source) : null;

  return (
    <main className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-8">
      <div className="grid gap-4">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link to="/library">
            <ArrowLeft />
            Library
          </Link>
        </Button>

        {state.status === 'ready' ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="grid gap-1">
              <h1 className="text-2xl font-semibold">
                {state.collection.title}
              </h1>
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                {formatVideoCount(state.collection.itemCount)}
                {state.collection.privacy === 'private' && (
                  <Badge variant="secondary">
                    <Lock />
                    Private
                  </Badge>
                )}
              </p>
            </div>
            {parsed && sourceInfo && (
              <Button asChild variant="outline">
                <a
                  href={sourceInfo.collectionUrl(parsed.externalId)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink />
                  Open on {sourceInfo.label}
                </a>
              </Button>
            )}
          </div>
        ) : (
          <Skeleton className="h-8 w-64" />
        )}
      </div>

      {state.status === 'loading' && (
        <div className={GRID}>
          {Array.from({ length: 8 }, (_, i) => (
            <ItemCardSkeleton key={i} />
          ))}
        </div>
      )}

      {state.status === 'not_found' && (
        <Card className="mx-auto w-full max-w-md">
          <CardHeader>
            <CardTitle>Playlist not found</CardTitle>
            <CardDescription>
              It may have been deleted on YouTube. Refresh the Library to see
              your current playlists.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {state.status === 'error' && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertTitle>{state.message}</AlertTitle>
          <AlertDescription>
            <Button variant="outline" size="sm" onClick={retry}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {state.status === 'ready' && state.items.length === 0 && (
        <p className="text-sm text-muted-foreground">
          This playlist has no videos Agreg can show.
        </p>
      )}

      {state.status === 'ready' && state.items.length > 0 && (
        <div className={GRID}>
          {state.items.map(item => (
            <ItemCard key={item.id} item={item} />
          ))}
        </div>
      )}

      {state.status === 'ready' && state.moreError && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>{state.moreError}</AlertDescription>
        </Alert>
      )}

      {state.status === 'ready' && state.nextCursor && (
        <LoadMore
          loading={state.loadingMore}
          // After an error, wait for a click instead of retrying in a loop.
          auto={!state.moreError}
          onLoad={() => void loadMore()}
        />
      )}

      {state.status === 'ready' && state.collection.unavailableCount > 0 && (
        <p className="text-sm text-muted-foreground">
          {hiddenLine(state.collection.unavailableCount)}
        </p>
      )}

      <PlayerDialog items={state.status === 'ready' ? state.items : []} />
    </main>
  );
}

function hiddenLine(count: number) {
  return count === 1
    ? '1 private or deleted video is hidden.'
    : `${count} private or deleted videos are hidden.`;
}
