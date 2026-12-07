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
  /** URL of the in-app player, or null when the source has none. */
  embedUrl: (externalId: string) => string | null;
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
