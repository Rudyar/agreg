import { describe, expect, it } from 'vitest';
import { selectChannelEvents } from '../../../../../src/youtube/sync/domain/channel-events';

const NOW = new Date('2026-12-05T12:00:00.000Z');
const healthy = {
  status: 'subscribed' as const,
  leaseExpiresAt: '2026-12-09T12:00:00.000Z'
};

const changes = (events: ReturnType<typeof selectChannelEvents>) =>
  events.map(event => [event.detail.channelId, event.detail.change]);

describe('selectChannelEvents', () => {
  it('publishes followed, unfollowed and repair, each channel once', () => {
    const events = selectChannelEvents({
      added: ['UCnew'],
      gone: ['UCgone'],
      followed: [
        { channelId: 'UCnew' },
        { channelId: 'UCok', hub: healthy },
        { channelId: 'UCbroken', hub: { status: 'denied' } },
        { channelId: 'UCnever' }
      ],
      now: NOW
    });
    expect(changes(events)).toEqual([
      ['UCgone', 'unfollowed'],
      ['UCnew', 'followed'],
      ['UCbroken', 'repair'],
      ['UCnever', 'repair']
    ]);
  });

  it('uses the CreatorFollowersChanged envelope', () => {
    const [event] = selectChannelEvents({
      added: ['UCnew'],
      gone: [],
      followed: [],
      now: NOW
    });
    expect(event).toEqual({
      source: 'agreg.youtube',
      detailType: 'CreatorFollowersChanged',
      detail: { channelId: 'UCnew', change: 'followed' }
    });
  });

  it('publishes nothing when every subscription is healthy', () => {
    expect(
      selectChannelEvents({
        added: [],
        gone: [],
        followed: [{ channelId: 'UCok', hub: healthy }],
        now: NOW
      })
    ).toEqual([]);
  });
});
