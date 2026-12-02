import { CircleAlert } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  type SubscriptionsState,
  useYouTubeConnection
} from './useYouTubeConnection';

export function YouTubeCard() {
  const {
    connection,
    subscriptions,
    busy,
    actionError,
    retry,
    connect,
    disconnect,
    loadSubscriptions
  } = useYouTubeConnection();

  const disconnectButton = (
    <Button
      variant="outline"
      size="sm"
      disabled={busy}
      onClick={() => void disconnect()}
    >
      Disconnect
    </Button>
  );

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>YouTube</CardTitle>
        {connection.status === 'ready' && (
          <CardDescription>
            {connection.connection.status === 'not_connected'
              ? 'Connect your account to read your subscriptions.'
              : `Channel: ${connection.connection.channelTitle ?? 'unknown'}`}
          </CardDescription>
        )}
      </CardHeader>

      <CardContent className="space-y-3">
        {connection.status === 'loading' && <Skeleton className="h-8 w-40" />}

        {connection.status === 'error' && (
          <ErrorAlert message={connection.message} onRetry={retry} />
        )}

        {connection.status === 'ready' &&
          connection.connection.status === 'not_connected' && (
            <Button size="sm" disabled={busy} onClick={() => void connect()}>
              {busy ? 'Opening Google…' : 'Connect YouTube'}
            </Button>
          )}

        {connection.status === 'ready' &&
          connection.connection.status === 'needs_reconnect' && (
            <>
              <Alert>
                <CircleAlert />
                <AlertDescription>
                  Google no longer accepts Agreg&apos;s access. Reconnect to
                  continue.
                </AlertDescription>
              </Alert>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => void connect()}
                >
                  Reconnect
                </Button>
                {disconnectButton}
              </div>
            </>
          )}

        {connection.status === 'ready' &&
          connection.connection.status === 'connected' && (
            <>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  disabled={subscriptions.status === 'loading'}
                  onClick={() => void loadSubscriptions()}
                >
                  List my subscriptions
                </Button>
                {disconnectButton}
              </div>
              <SubscriptionList
                state={subscriptions}
                onRetry={() => void loadSubscriptions()}
                onMore={() => void loadSubscriptions(true)}
              />
            </>
          )}

        {actionError && <ErrorAlert message={actionError} />}
      </CardContent>
    </Card>
  );
}

function SubscriptionList({
  state,
  onRetry,
  onMore
}: {
  state: SubscriptionsState;
  onRetry: () => void;
  onMore: () => void;
}) {
  if (state.status === 'idle') return null;
  if (state.status === 'loading') return <Skeleton className="h-24 w-full" />;
  if (state.status === 'error') {
    return <ErrorAlert message={state.message} onRetry={onRetry} />;
  }
  if (state.items.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">No subscriptions found.</p>
    );
  }

  return (
    <>
      <ul className="divide-y rounded-lg border">
        {state.items.map(item => (
          <li key={item.channelId} className="flex items-center gap-3 p-2">
            {item.thumbnailUrl && (
              <img
                src={item.thumbnailUrl}
                alt=""
                className="size-8 rounded-full"
              />
            )}
            <span className="text-sm">{item.title}</span>
          </li>
        ))}
      </ul>
      {state.nextPageToken && (
        <Button
          variant="outline"
          size="sm"
          disabled={state.loadingMore}
          onClick={onMore}
        >
          {state.loadingMore ? 'Loading…' : 'Load more'}
        </Button>
      )}
    </>
  );
}

function ErrorAlert({
  message,
  onRetry
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <Alert variant="destructive">
      <CircleAlert />
      <AlertDescription className="flex items-center justify-between gap-4">
        <span>{message}</span>
        {onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Retry
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
