import { describe, expect, it } from 'vitest';
import {
  leaseEnd,
  needsHubRepair,
  planHubAction,
  type HubSubscription
} from '../../../../src/youtube/domain/hub-subscription';

const NOW = new Date('2026-12-05T12:00:00.000Z');
const inDays = (days: number) =>
  new Date(NOW.getTime() + days * 24 * 60 * 60_000).toISOString();
const minutesAgo = (minutes: number) =>
  new Date(NOW.getTime() - minutes * 60_000).toISOString();

const healthy: HubSubscription = {
  status: 'subscribed',
  leaseExpiresAt: inDays(4)
};

describe('planHubAction', () => {
  it.each<[string, HubSubscription | undefined, string]>([
    ['never asked', undefined, 'subscribe'],
    ['healthy', healthy, 'none'],
    [
      'lease ending',
      { status: 'subscribed', leaseExpiresAt: inDays(1) },
      'subscribe'
    ],
    ['lease unknown', { status: 'subscribed' }, 'subscribe'],
    [
      'subscribing',
      { status: 'subscribing', requestedAt: minutesAgo(5) },
      'subscribe'
    ],
    ['unsubscribing', { status: 'unsubscribing' }, 'subscribe'],
    ['unsubscribed', { status: 'unsubscribed' }, 'subscribe'],
    ['denied', { status: 'denied' }, 'subscribe']
  ])('followed, %s: %s', (_, hub, action) => {
    expect(planHubAction(true, hub, NOW)).toBe(action);
  });

  it.each<[string, HubSubscription | undefined, string]>([
    ['never asked', undefined, 'none'],
    ['unsubscribed', { status: 'unsubscribed' }, 'none'],
    ['subscribed', healthy, 'unsubscribe'],
    ['subscribing', { status: 'subscribing' }, 'unsubscribe'],
    ['unsubscribing', { status: 'unsubscribing' }, 'unsubscribe'],
    ['denied', { status: 'denied' }, 'unsubscribe']
  ])('not followed, %s: %s', (_, hub, action) => {
    expect(planHubAction(false, hub, NOW)).toBe(action);
  });

  it('renews only once less than 2 days are left', () => {
    const at = (days: number): HubSubscription => ({
      status: 'subscribed',
      leaseExpiresAt: inDays(days)
    });
    expect(planHubAction(true, at(2.01), NOW)).toBe('none');
    expect(planHubAction(true, at(2), NOW)).toBe('subscribe');
    expect(planHubAction(true, at(-1), NOW)).toBe('subscribe');
  });
});

describe('needsHubRepair', () => {
  it('leaves a healthy subscription alone', () => {
    expect(needsHubRepair(healthy, NOW)).toBe(false);
  });

  it('waits an hour before asking again', () => {
    const subscribing = (minutes: number): HubSubscription => ({
      status: 'subscribing',
      requestedAt: minutesAgo(minutes)
    });
    expect(needsHubRepair(subscribing(59), NOW)).toBe(false);
    expect(needsHubRepair(subscribing(61), NOW)).toBe(true);
    expect(needsHubRepair({ status: 'subscribing' }, NOW)).toBe(true);
  });

  it.each<HubSubscription | undefined>([
    undefined,
    { status: 'subscribed', leaseExpiresAt: inDays(1) },
    { status: 'unsubscribing', requestedAt: minutesAgo(1) },
    { status: 'unsubscribed' },
    { status: 'denied' }
  ])('repairs %j', hub => {
    expect(needsHubRepair(hub, NOW)).toBe(true);
  });
});

describe('leaseEnd', () => {
  it('adds the lease to now', () => {
    expect(leaseEnd(NOW, 432000)).toBe('2026-12-10T12:00:00.000Z');
  });
});
