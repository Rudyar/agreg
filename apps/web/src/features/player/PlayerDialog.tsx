import { useState } from 'react';
import type { FeedItem } from '@agreg/shared';
import { Check, ExternalLink, RotateCcw } from 'lucide-react';
import { saveProgress } from '@/api/progress';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { resumeAt } from '@/features/progress/progress';
import {
  rememberProgress,
  useItemProgress
} from '@/features/progress/progressStore';
import { useProgressReporter } from '@/features/progress/useProgressReporter';
import { formatDuration, formatRelative } from '@/lib/format';
import { parseId, sourceOf } from '@/sources';
import { usePlayer } from './usePlayer';

/**
 * In-app player for the item named in ?watch=. `items` gives the title,
 * creator and progress; a link to an item not loaded yet still plays, from
 * the start and with less detail.
 */
export function PlayerDialog({ items }: { items: FeedItem[] }) {
  const { openId, close } = usePlayer();
  const item = openId ? items.find(i => i.id === openId) : undefined;

  return (
    <Dialog
      open={openId !== null}
      onOpenChange={open => {
        if (!open) close();
      }}
    >
      <DialogContent className="sm:max-w-4xl">
        {/* A fresh player, resume point and reporter for every item. */}
        {openId && <PlayerBody key={openId} id={openId} item={item} />}
      </DialogContent>
    </Dialog>
  );
}

function PlayerBody({ id, item }: { id: string; item: FeedItem | undefined }) {
  const parsed = parseId(id);
  const source = parsed ? sourceOf(parsed.source) : null;
  const progress = useItemProgress(item ?? { id });
  // Read once: later saves must not restart the video.
  const [opened] = useState(() => ({
    progress,
    start: resumeAt(progress, item?.durationSeconds ?? 0)
  }));
  const report = useProgressReporter(id, opened.progress);
  const [toggling, setToggling] = useState(false);
  const watched = progress?.watched ?? false;

  const toggleWatched = async () => {
    setToggling(true);
    try {
      rememberProgress(id, await saveProgress(id, { watched: !watched }));
    } catch {
      // The button stays as it was: the user can try again.
    } finally {
      setToggling(false);
    }
  };

  const Player = source?.Player;
  const details = item
    ? [
        item.creatorTitle,
        formatRelative(item.publishedAt),
        formatDuration(item.durationSeconds)
      ]
    : ['Playing in Agreg'];
  if (opened.start > 0) {
    details.push(`resumed at ${formatDuration(opened.start)}`);
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="pr-6 leading-snug">
          {item?.title ?? 'Video'}
        </DialogTitle>
        <DialogDescription>{details.join(' · ')}</DialogDescription>
      </DialogHeader>

      {parsed && Player ? (
        <Player
          externalId={parsed.externalId}
          title={item?.title ?? 'Video player'}
          startSeconds={opened.start}
          onProgress={report}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          This item can&apos;t be played here.
        </p>
      )}

      {parsed && source && (
        <DialogFooter>
          <Button
            variant="outline"
            disabled={toggling}
            onClick={() => void toggleWatched()}
          >
            {watched ? <RotateCcw /> : <Check />}
            {watched ? 'Mark as unwatched' : 'Mark as watched'}
          </Button>
          <Button asChild>
            <a
              href={source.itemUrl(parsed.externalId)}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink />
              Open on {source.label}
            </a>
          </Button>
        </DialogFooter>
      )}
    </>
  );
}
