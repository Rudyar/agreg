import { CircleAlert, RefreshCw } from 'lucide-react';
import { Link } from 'react-router';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { GRID } from '@/features/feed/grid';
import { useYouTubeConnection } from '@/features/settings/useYouTubeConnection';
import { formatRelative } from '@/lib/format';
import { CollectionCard, CollectionCardSkeleton } from './CollectionCard';
import { useLibrary } from './useLibrary';

export function LibraryPage() {
  const { state, retry, refreshing, message, refresh } = useLibrary();
  const { connection } = useYouTubeConnection();
  const youtube =
    connection.status === 'ready' ? connection.connection.status : null;

  return (
    <main className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Library</h1>
          <p className="text-sm text-muted-foreground">
            {state.status === 'ready' && state.syncedAt
              ? `Your YouTube playlists · updated ${formatRelative(state.syncedAt)}`
              : 'Your YouTube playlists'}
          </p>
        </div>
        {youtube !== 'not_connected' && (
          <Button
            variant="outline"
            disabled={refreshing}
            onClick={() => void refresh()}
          >
            <RefreshCw className={refreshing ? 'animate-spin' : undefined} />
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </Button>
        )}
      </div>

      {message && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>{message}</AlertDescription>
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
              to refresh your playlists.
            </p>
          </AlertDescription>
        </Alert>
      )}

      {state.status === 'loading' && (
        <div className={GRID}>
          {Array.from({ length: 8 }, (_, i) => (
            <CollectionCardSkeleton key={i} />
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
        <EmptyLibrary
          notConnected={youtube === 'not_connected'}
          refreshing={refreshing}
        />
      )}

      {state.status === 'ready' && state.items.length > 0 && (
        <div className={GRID}>
          {state.items.map(collection => (
            <CollectionCard key={collection.id} collection={collection} />
          ))}
        </div>
      )}
    </main>
  );
}

function EmptyLibrary({
  notConnected,
  refreshing
}: {
  notConnected: boolean;
  refreshing: boolean;
}) {
  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>
          {notConnected ? 'Connect YouTube to start' : 'No playlists yet'}
        </CardTitle>
        <CardDescription>
          {notConnected
            ? 'Agreg shows the playlists of your YouTube channel.'
            : refreshing
              ? 'Importing your playlists. They appear in a moment.'
              : 'Press Refresh to import the playlists of your channel.'}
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
