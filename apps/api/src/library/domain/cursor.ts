// The cursor of a collection's items: an offset in its ordered item ids. A
// refresh between two pages can shift the list by a few videos: acceptable.

/** Items per page. */
export const COLLECTION_PAGE_SIZE = 30;

/** Up to 5000 videos per playlist on YouTube: 5 digits are enough. */
const OFFSET = /^\d{1,5}$/;

/**
 * The ids of one page and the cursor of the next, or null when the cursor
 * is not an offset. Pure.
 */
export function pageOf(
  itemIds: readonly string[],
  cursor: string | undefined,
  size = COLLECTION_PAGE_SIZE
): { ids: string[]; nextCursor: string | null } | null {
  let start = 0;
  if (cursor !== undefined) {
    if (!OFFSET.test(cursor)) return null;
    start = Number(cursor);
  }
  const end = start + size;
  return {
    ids: itemIds.slice(start, end),
    nextCursor: end < itemIds.length ? String(end) : null
  };
}
