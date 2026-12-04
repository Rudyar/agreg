// What a push says: the Atom document the hub POSTs. Only the video ids
// matter, video-details fetches everything else from the API. Read with
// regular expressions rather than an XML parser: the body is only parsed
// once its signature is valid, and every id is checked against its shape.
import { VideoId } from '../../domain/ids';

export type PushFeed = {
  /** New or edited videos, each once. */
  videoIds: string[];
  /** Deleted or privated videos (Atom tombstones), each once. */
  deletedVideoIds: string[];
};

const VIDEO_ID = /<yt:videoId>\s*([^<\s]+)\s*<\/yt:videoId>/g;
const DELETED = /<(?:[\w-]+:)?deleted-entry\b[^>]*\bref="yt:video:([^"]+)"/g;

/** Pure. Ids that do not have a YouTube shape are dropped. */
export function parsePushFeed(xml: string): PushFeed {
  return {
    videoIds: validIds(xml, VIDEO_ID),
    deletedVideoIds: validIds(xml, DELETED)
  };
}

function validIds(xml: string, pattern: RegExp): string[] {
  const ids = new Set<string>();
  for (const [, id] of xml.matchAll(pattern)) {
    if (VideoId.safeParse(id).success && id) ids.add(id);
  }
  return [...ids];
}
