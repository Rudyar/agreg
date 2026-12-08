import type { ItemProgress } from '@agreg/shared';

/** Below this, opening a video by mistake does not count as progress. */
export const MIN_POSITION_SECONDS = 5;
/** While playing, the position is saved this often. */
export const REPORT_EVERY_MS = 15_000;
/** Closer than this to the end, a resume would only show the end screen. */
const END_MARGIN_SECONDS = 10;

/** Where the player starts: where the user stopped, unless watched. */
export function resumeAt(
  progress: ItemProgress | undefined,
  durationSeconds: number
): number {
  if (!progress || progress.watched) return 0;
  const position = Math.floor(progress.positionSeconds);
  if (position < MIN_POSITION_SECONDS) return 0;
  if (durationSeconds > 0 && position >= durationSeconds - END_MARGIN_SECONDS) {
    return 0;
  }
  return position;
}

/** How full the red bar is, 0 to 100, or null for no bar. */
export function progressPercent(
  progress: ItemProgress | undefined,
  durationSeconds: number
): number | null {
  if (!progress) return null;
  if (progress.watched) return 100;
  if (durationSeconds <= 0 || progress.positionSeconds <= 0) return null;
  const percent = (progress.positionSeconds / durationSeconds) * 100;
  return Math.min(100, Math.max(2, Math.round(percent)));
}

/** The newer of two progress values (another device may be ahead). */
export function newest(
  a: ItemProgress | undefined,
  b: ItemProgress | undefined
): ItemProgress | undefined {
  if (!a) return b;
  if (!b) return a;
  return a.updatedAt >= b.updatedAt ? a : b;
}
