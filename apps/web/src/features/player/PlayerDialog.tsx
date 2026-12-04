import type { FeedItem } from '@agreg/shared';
import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { formatDuration, formatRelative } from '@/lib/format';
import { parseId, sourceOf } from '@/sources';
import { usePlayer } from './usePlayer';

/**
 * In-app player for the item named in ?watch=. `items` gives the title and
 * creator; a link to an item not loaded yet still plays, with less detail.
 */
export function PlayerDialog({ items }: { items: FeedItem[] }) {
  const { openId, close } = usePlayer();
  const item = openId ? items.find(i => i.id === openId) : undefined;
  const parsed = openId ? parseId(openId) : null;
  const source = parsed ? sourceOf(parsed.source) : null;
  const embed = parsed && source ? source.embedUrl(parsed.externalId) : null;

  return (
    <Dialog
      open={openId !== null}
      onOpenChange={open => {
        if (!open) close();
      }}
    >
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="pr-6 leading-snug">
            {item?.title ?? 'Video'}
          </DialogTitle>
          <DialogDescription>
            {item
              ? `${item.creatorTitle} · ${formatRelative(item.publishedAt)} · ${formatDuration(item.durationSeconds)}`
              : 'Playing in Agreg'}
          </DialogDescription>
        </DialogHeader>

        {embed ? (
          <iframe
            key={embed}
            src={embed}
            title={item?.title ?? 'Video player'}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="aspect-video w-full rounded-md bg-black"
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            This item can&apos;t be played here.
          </p>
        )}

        {parsed && source && (
          <DialogFooter>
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
      </DialogContent>
    </Dialog>
  );
}
