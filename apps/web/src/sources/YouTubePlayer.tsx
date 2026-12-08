import { useEffect, useRef, useState } from 'react';
import type { PlayerProps } from './index';
import {
  YT_ENDED,
  YT_PAUSED,
  YT_PLAYING,
  type YTPlayer,
  loadIframeApi
} from './youtube-iframe-api';

/** How often the position is read while playing. */
const TICK_MS = 5000;

/**
 * The YouTube embed, driven by the IFrame Player API so the app can start
 * at a position and read where the user is.
 */
export function YouTubePlayer({
  externalId,
  title,
  startSeconds,
  onProgress
}: PlayerProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  // The latest callback, without re-creating the player when it changes.
  const onProgressRef = useRef(onProgress);
  useEffect(() => {
    onProgressRef.current = onProgress;
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let player: YTPlayer | null = null;
    let ready = false;
    let timer: number | undefined;
    let cancelled = false;

    const report = (event: Parameters<typeof onProgress>[1]) => {
      if (!player || !ready) return;
      onProgressRef.current(player.getCurrentTime(), event);
    };
    const stopTicking = () => {
      window.clearInterval(timer);
      timer = undefined;
    };
    // The tab is hidden or closed: save now, it may never come back.
    const onHide = () => {
      if (document.visibilityState === 'hidden') report('close');
    };

    loadIframeApi().then(
      YT => {
        if (cancelled) return;
        // The API replaces this element with its iframe: React never owns it.
        const target = document.createElement('div');
        host.append(target);
        player = new YT.Player(target, {
          host: 'https://www.youtube-nocookie.com',
          videoId: externalId,
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 1,
            playsinline: 1,
            rel: 0,
            start: Math.floor(startSeconds)
          },
          events: {
            onReady: () => {
              ready = true;
            },
            onStateChange: ({ data }) => {
              if (data === YT_PLAYING) {
                timer ??= window.setInterval(() => {
                  report('tick');
                }, TICK_MS);
              } else if (data === YT_PAUSED) {
                stopTicking();
                report('pause');
              } else if (data === YT_ENDED) {
                stopTicking();
                report('end');
              }
            }
          }
        });
      },
      () => {
        if (!cancelled) setFailed(true);
      }
    );
    document.addEventListener('visibilitychange', onHide);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onHide);
      stopTicking();
      report('close');
      player?.destroy();
      host.replaceChildren();
    };
  }, [externalId, startSeconds]);

  if (failed) {
    return (
      <p className="text-sm text-muted-foreground">
        The YouTube player could not load. Open the video on YouTube instead.
      </p>
    );
  }

  return (
    <div
      ref={hostRef}
      title={title}
      className="aspect-video w-full overflow-hidden rounded-md bg-black"
    />
  );
}
