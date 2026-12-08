/** A YouTube video id: 11 characters of letters, digits, - and _. */
const YOUTUBE_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * The itemId behind a URL's {source}/{externalId}, or null when it cannot
 * be one (then the answer is 404, never a DynamoDB read). Pure.
 */
export function itemIdOf(
  source: string | undefined,
  externalId: string | undefined
): string | null {
  if (source !== 'youtube' || !externalId) return null;
  if (!YOUTUBE_VIDEO_ID.test(externalId)) return null;
  return `${source}#${externalId}`;
}
