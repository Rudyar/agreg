import { useState } from 'react';
import type { User } from 'oidc-client-ts';
import { CircleAlert, RefreshCw } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { signOut } from '@/auth/session';
import { formatDate, formatDuration } from '@/lib/format';
import { useFeed } from './useFeed';
import { useSync } from './useSync';
import { YouTubeCard } from './YouTubeCard';

export function FeedScreen({ user }: { user: User }) {
  const { state, retry, refresh, loadMore } = useFeed();
  const sync = useSync(() => void refresh());
  const [signingOut, setSigningOut] = useState(false);
  const email = user.profile.email ?? user.profile.sub;

  return (
    <div className="mx-auto max-w-2xl p-4">
      <header className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-lg font-semibold">Agreg</h1>
        <div className="flex min-w-0 items-center gap-3">
          <span className="truncate text-sm text-muted-foreground">
            {email}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={signingOut}
            onClick={() => {
              setSigningOut(true);
              void signOut();
            }}
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </Button>
        </div>
      </header>

      <YouTubeCard />

      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="font-medium">Feed</h2>
        <div className="flex min-w-0 items-center gap-3">
          {sync.message && (
            <span className="truncate text-sm text-destructive">
              {sync.message}
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={sync.running}
            onClick={() => void sync.start()}
          >
            <RefreshCw className={sync.running ? 'animate-spin' : undefined} />
            {sync.running ? 'Syncing…' : 'Sync'}
          </Button>
        </div>
      </div>

      <main>
        {state.status === 'loading' && <FeedSkeleton />}

        {state.status === 'error' && (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription className="flex items-center justify-between gap-4">
              <span>{state.message}</span>
              <Button variant="outline" size="sm" onClick={retry}>
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {state.status === 'ready' && state.items.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No items in your feed.
          </p>
        )}

        {state.status === 'ready' && state.items.length > 0 && (
          <>
            <ul className="divide-y rounded-lg border">
              {state.items.map(item => (
                <li key={item.id}>
                  <a
                    href={watchUrl(item.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex gap-3 p-3 hover:bg-muted/50"
                  >
                    {item.thumbnailUrl && (
                      <img
                        src={item.thumbnailUrl}
                        alt=""
                        loading="lazy"
                        className="aspect-video w-32 shrink-0 rounded object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="line-clamp-2 font-medium">{item.title}</p>
                      <p className="text-sm text-muted-foreground">
                        {item.creatorTitle} · {formatDate(item.publishedAt)} ·{' '}
                        {formatDuration(item.durationSeconds)}
                      </p>
                    </div>
                  </a>
                </li>
              ))}
            </ul>

            {state.moreError && (
              <p className="mt-3 text-sm text-destructive">{state.moreError}</p>
            )}

            {state.nextCursor && (
              <Button
                variant="outline"
                className="mt-4 w-full"
                disabled={state.loadingMore}
                onClick={() => void loadMore()}
              >
                {state.loadingMore ? 'Loading…' : 'Load more'}
              </Button>
            )}
          </>
        )}
      </main>
    </div>
  );
}

/** Opens the video on YouTube until the app has its own player. */
function watchUrl(itemId: string) {
  const videoId = itemId.slice('youtube#'.length);
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

function FeedSkeleton() {
  return (
    <ul className="divide-y rounded-lg border" aria-busy="true">
      {Array.from({ length: 5 }, (_, i) => (
        <li key={i} className="grid gap-2 p-3">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </li>
      ))}
    </ul>
  );
}
