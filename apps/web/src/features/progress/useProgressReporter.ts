import { useCallback, useRef } from 'react';
import type { ItemProgress } from '@agreg/shared';
import { saveProgress } from '@/api/progress';
import { MIN_POSITION_SECONDS, REPORT_EVERY_MS } from './progress';
import { rememberProgress } from './progressStore';

/** Why the player reports: still playing, or a moment worth saving now. */
export type ProgressEvent = 'tick' | 'pause' | 'end' | 'close';

/**
 * Saves the position the player reports: every 15 s while playing, and at
 * once on pause, end and close. Failures are dropped: the next report
 * carries a newer position anyway.
 */
export function useProgressReporter(
  itemId: string,
  initial: ItemProgress | undefined
) {
  const lastSentRef = useRef({
    at: 0,
    position: initial?.positionSeconds ?? 0
  });

  return useCallback(
    (positionSeconds: number, event: ProgressEvent) => {
      const position = Math.floor(positionSeconds);
      const last = lastSentRef.current;
      if (position === last.position) return;
      // A video opened by mistake leaves no trace.
      if (event !== 'end' && position < MIN_POSITION_SECONDS && !initial) {
        return;
      }
      const now = Date.now();
      if (event === 'tick' && now - last.at < REPORT_EVERY_MS) return;

      lastSentRef.current = { at: now, position };
      saveProgress(itemId, { positionSeconds: position }).then(
        progress => {
          rememberProgress(itemId, progress);
        },
        () => {
          // Dropped: see above.
        }
      );
    },
    [itemId, initial]
  );
}
