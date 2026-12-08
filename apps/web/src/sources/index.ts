import type { ComponentType } from 'react';
import type { Source } from '@agreg/shared';
import { youtube } from './youtube';

/**
 * Everything the UI needs to know about one source. Screens never test for a
 * source by name: they ask the registry, so a new source is one new file.
 */
export type SourceInfo = {
  label: string;
  /** Link to the item on the source's own site or app. */
  itemUrl: (externalId: string) => string;
  /** Link to the creator (channel, artist, account). */
  creatorUrl: (externalId: string) => string;
  /** Link to a collection (playlist) on the source. */
  collectionUrl: (externalId: string) => string;
  /** The in-app player, or null when the source has none. */
  Player: ComponentType<PlayerProps> | null;
};

/** What every in-app player gets, whatever the source. */
export type PlayerProps = {
  externalId: string;
  title: string;
  /** Where to start, in seconds: the resume position. */
  startSeconds: number;
  /**
   * Where the user is. 'tick' while playing (every few seconds), the others
   * when it is worth saving at once.
   */
  onProgress: (
    positionSeconds: number,
    event: 'tick' | 'pause' | 'end' | 'close'
  ) => void;
};

const SOURCES: Record<Source, SourceInfo> = { youtube };

export function sourceOf(source: Source): SourceInfo {
  return SOURCES[source];
}

/** Ids are '<source>#<externalId>', for example 'youtube#dQw4w9WgXcQ'. */
export function parseId(
  id: string
): { source: Source; externalId: string } | null {
  const hash = id.indexOf('#');
  if (hash <= 0) return null;
  const source = id.slice(0, hash);
  const externalId = id.slice(hash + 1);
  if (!isSource(source) || externalId === '') return null;
  return { source, externalId };
}

function isSource(value: string): value is Source {
  return Object.hasOwn(SOURCES, value);
}
