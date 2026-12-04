import { describe, expect, it } from 'vitest';
import { groupByDay } from './groupByDay';

const now = new Date(2026, 11, 3, 21, 0); // 3 Dec 2026, 21:00 local
const at = (month: number, day: number, hour = 12) => ({
  publishedAt: new Date(2026, month, day, hour).toISOString()
});

describe('groupByDay', () => {
  it('labels today, yesterday, this week, then months', () => {
    const groups = groupByDay(
      [
        at(11, 3, 8),
        at(11, 3, 1),
        at(11, 2, 23),
        at(10, 29),
        at(10, 10),
        at(9, 2)
      ],
      now
    );
    expect(groups.map(g => [g.label, g.items.length])).toEqual([
      ['Today', 2],
      ['Yesterday', 1],
      ['This week', 1],
      ['November 2026', 1],
      ['October 2026', 1]
    ]);
  });

  it('uses calendar days, not 24 hour windows', () => {
    // 23:30 yesterday is less than 24h ago but still "Yesterday".
    const [group] = groupByDay([at(11, 2, 23)], new Date(2026, 11, 3, 0, 30));
    expect(group?.label).toBe('Yesterday');
  });

  it('returns no groups for no items', () => {
    expect(groupByDay([], now)).toEqual([]);
  });
});
