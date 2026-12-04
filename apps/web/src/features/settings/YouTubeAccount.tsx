import { CircleAlert } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useYouTubeConnection } from './useYouTubeConnection';

/** YouTube row of Connected accounts: status and connect/disconnect. */
export function YouTubeAccount() {
  const { connection, busy, actionError, retry, connect, disconnect } =
    useYouTubeConnection();

  if (connection.status === 'loading') return <Skeleton className="h-9" />;

  if (connection.status === 'error') {
    return (
      <Alert variant="destructive">
        <CircleAlert />
        <AlertDescription className="flex items-center justify-between gap-4">
          <span>{connection.message}</span>
          <Button variant="outline" size="sm" onClick={retry}>
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const { status, channelTitle } = connection.connection;

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">YouTube</p>
          {channelTitle && (
            <p className="truncate text-sm text-muted-foreground">
              {channelTitle}
            </p>
          )}
        </div>

        {status === 'connected' && <Badge variant="secondary">Connected</Badge>}
        {status === 'needs_reconnect' && (
          <Badge variant="destructive">Access expired</Badge>
        )}

        {status !== 'connected' && (
          <Button disabled={busy} onClick={() => void connect()}>
            {status === 'needs_reconnect' ? 'Reconnect' : 'Connect'}
          </Button>
        )}
        {status !== 'not_connected' && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void disconnect()}
          >
            Disconnect
          </Button>
        )}
      </div>

      {actionError && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
