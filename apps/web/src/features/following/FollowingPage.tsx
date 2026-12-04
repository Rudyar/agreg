import { CircleAlert, ExternalLink } from 'lucide-react';
import { Link } from 'react-router';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatRelative } from '@/lib/format';
import { sourceOf } from '@/sources';
import { useFollowing } from './useFollowing';

const youtube = sourceOf('youtube');

export function FollowingPage() {
  const { state, retry } = useFollowing();

  return (
    <main className="mx-auto grid max-w-2xl gap-8 px-4 py-8 sm:px-8">
      <div>
        <h1 className="text-2xl font-semibold">Following</h1>
        <p className="text-sm text-muted-foreground">
          {state.status === 'ready'
            ? summary(state.items.length, state.syncedAt)
            : 'Channels you subscribe to'}
        </p>
      </div>

      {state.status === 'loading' && (
        <Card>
          <CardContent className="grid gap-4">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="size-10 rounded-full" />
                <Skeleton className="h-4 w-40" />
              </div>
            ))}
          </CardContent>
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
        <Card>
          <CardHeader>
            <CardTitle>No channels yet</CardTitle>
            <CardDescription>
              Connect YouTube in Settings, then sync from the feed.
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <Button asChild variant="outline">
              <Link to="/settings">Go to settings</Link>
            </Button>
          </CardFooter>
        </Card>
      )}

      {state.status === 'ready' && state.items.length > 0 && (
        <Card>
          <CardContent className="grid gap-4">
            {state.items.map(channel => (
              <div key={channel.channelId} className="flex items-center gap-3">
                <Avatar className="size-10">
                  {channel.thumbnailUrl && (
                    <AvatarImage src={channel.thumbnailUrl} alt="" />
                  )}
                  <AvatarFallback>
                    {channel.title.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="flex-1 truncate font-medium">
                  {channel.title}
                </span>
                <Button asChild variant="ghost" size="icon">
                  <a
                    href={youtube.creatorUrl(channel.channelId)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Open ${channel.title} on ${youtube.label}`}
                  >
                    <ExternalLink />
                  </a>
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </main>
  );
}

function summary(count: number, syncedAt: string | null) {
  const channels = `${count} ${count === 1 ? 'channel' : 'channels'}`;
  return syncedAt
    ? `${channels} · synced from YouTube ${formatRelative(syncedAt)}`
    : channels;
}
