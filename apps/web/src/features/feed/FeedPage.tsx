import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { CircleAlert, RefreshCw } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { PlayerDialog } from '@/features/player/PlayerDialog';
import { useYouTubeConnection } from '@/features/settings/useYouTubeConnection';
import { groupByDay } from './groupByDay';
import { ItemCard, ItemCardSkeleton } from './ItemCard';
import { useFeed } from './useFeed';
import { useSync } from './useSync';

const GRID =
  'grid gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

export function FeedPage() {
  const { state, retry, refresh, loadMore } = useFeed();
  const sync = useSync(() => void refresh());
  const { connection } = useYouTubeConnection();
  const youtube =
    connection.status === 'ready' ? connection.connection.status : null;

  return (
    <main className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Feed</h1>
          <p className="text-sm text-muted-foreground">
            New videos from the channels you follow
          </p>
        </div>
        {youtube !== 'not_connected' && (
          <Button
            variant="outline"
            disabled={sync.running}
            onClick={() => void sync.start()}
          >
            <RefreshCw className={sync.running ? 'animate-spin' : undefined} />
            {sync.running ? 'Syncing…' : 'Sync'}
          </Button>
        )}
      </div>

      {sync.message && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>{sync.message}</AlertDescription>
        </Alert>
      )}

      {youtube === 'needs_reconnect' && (
        <Alert>
          <CircleAlert />
          <AlertTitle>YouTube access expired</AlertTitle>
          <AlertDescription>
            <p>
              Reconnect in{' '}
              <Link to="/settings" className="underline">
                Settings
              </Link>{' '}
              to get new videos.
            </p>
          </AlertDescription>
        </Alert>
      )}

      {state.status === 'loading' && (
        <div className={GRID}>
          {Array.from({ length: 8 }, (_, i) => (
            <ItemCardSkeleton key={i} />
          ))}
        </div>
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
        <EmptyFeed
          notConnected={youtube === 'not_connected'}
          syncing={sync.running}
        />
      )}

      {state.status === 'ready' &&
        groupByDay(state.items).map(group => (
          <section key={group.label} className="grid gap-4">
            <h2 className="font-semibold">{group.label}</h2>
            <div className={GRID}>
              {group.items.map(item => (
                <ItemCard key={item.id} item={item} />
              ))}
            </div>
          </section>
        ))}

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

      <PlayerDialog items={state.status === 'ready' ? state.items : []} />
    </main>
  );
}

function EmptyFeed({
  notConnected,
  syncing
}: {
  notConnected: boolean;
  syncing: boolean;
}) {
  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>
          {notConnected ? 'Connect YouTube to start' : 'No videos yet'}
        </CardTitle>
        <CardDescription>
          {notConnected
            ? 'Agreg shows the latest videos from the channels you subscribe to.'
            : syncing
              ? 'Importing your subscriptions. Videos appear in a moment.'
              : 'Press Sync to import the latest videos from your subscriptions.'}
        </CardDescription>
      </CardHeader>
      {notConnected && (
        <CardFooter>
          <Button asChild>
            <Link to="/settings">Go to settings</Link>
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}

/** Loads the next page when it scrolls into view, or on click. */
function LoadMore({
  loading,
  auto,
  onLoad
}: {
  loading: boolean;
  auto: boolean;
  onLoad: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const onLoadRef = useRef(onLoad);
  useEffect(() => {
    onLoadRef.current = onLoad;
  });

  useEffect(() => {
    const element = ref.current;
    // A fresh observer after each page reports at once if the button is
    // still in view, so a tall screen keeps filling.
    if (!element || !auto || loading) return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) onLoadRef.current();
      },
      { rootMargin: '600px 0px' }
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [auto, loading]);

  return (
    <Button ref={ref} variant="outline" disabled={loading} onClick={onLoad}>
      {loading ? 'Loading…' : 'Load more'}
    </Button>
  );
}
