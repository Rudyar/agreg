import { Link } from 'react-router';
import { CircleAlert } from 'lucide-react';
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
import { GRID } from './grid';
import { groupByDay } from './groupByDay';
import { ItemCard, ItemCardSkeleton } from './ItemCard';
import { LoadMore } from './LoadMore';
import { useFeed } from './useFeed';

export function FeedPage() {
  const { state, retry, loadMore } = useFeed();
  const { connection } = useYouTubeConnection();
  const youtube =
    connection.status === 'ready' ? connection.connection.status : null;

  return (
    <main className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-8">
      <div>
        <h1 className="text-2xl font-semibold">Feed</h1>
        <p className="text-sm text-muted-foreground">
          New videos from the channels you follow
        </p>
      </div>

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
        <EmptyFeed notConnected={youtube === 'not_connected'} />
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

function EmptyFeed({ notConnected }: { notConnected: boolean }) {
  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>
          {notConnected ? 'Connect YouTube to start' : 'No videos yet'}
        </CardTitle>
        <CardDescription>
          {notConnected
            ? 'Agreg shows the latest videos from the channels you subscribe to.'
            : 'Your subscriptions are imported in the background, so videos appear within a few minutes. To force it, use Sync now in Settings.'}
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
