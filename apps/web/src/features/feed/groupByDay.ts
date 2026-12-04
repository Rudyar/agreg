const monthFormat = new Intl.DateTimeFormat('en', {
  month: 'long',
  year: 'numeric'
});

export type FeedGroup<T> = { label: string; items: T[] };

/**
 * Groups items (newest first) under "Today", "Yesterday", "This week", then
 * one group per month, in the viewer's time zone.
 */
export function groupByDay<T extends { publishedAt: string }>(
  items: T[],
  now = new Date()
): FeedGroup<T>[] {
  const groups: FeedGroup<T>[] = [];
  const today = startOfDay(now);

  for (const item of items) {
    const label = labelFor(new Date(item.publishedAt), today);
    const last = groups.at(-1);
    if (last?.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }
  return groups;
}

function labelFor(date: Date, today: number): string {
  if (Number.isNaN(date.getTime())) return 'Earlier';
  const days = Math.round((today - startOfDay(date)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'This week';
  return monthFormat.format(date);
}

/** Local midnight, so "yesterday" follows the calendar, not 24 hours. */
function startOfDay(date: Date): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ).getTime();
}
