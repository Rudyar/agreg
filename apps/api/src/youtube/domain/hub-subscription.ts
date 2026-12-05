// The WebSub subscription of one YouTube channel at Google's hub: one per
// channel, shared by every Agreg user who follows it. Stored on the creator
// row. Pure: the rules only, no I/O.

/**
 * - subscribing / unsubscribing: we asked the hub, it has not confirmed yet.
 * - subscribed / unsubscribed: the hub confirmed (its verification GET).
 * - denied: the hub refused or dropped the subscription.
 */
export type HubStatus =
  'subscribing' | 'subscribed' | 'unsubscribing' | 'unsubscribed' | 'denied';

export type HubSubscription = {
  status: HubStatus;
  /** Last time we asked the hub for something. */
  requestedAt?: string;
  /** End of the lease the hub granted, only while subscribed. */
  leaseExpiresAt?: string;
};

export type HubAction = 'subscribe' | 'unsubscribe' | 'none';

/** A lease with less than this left is renewed. */
export const RENEW_BEFORE_DAYS = 2;

/** A request the hub has not confirmed after this long is sent again. */
export const RETRY_AFTER_MINUTES = 60;

const DAY_MS = 24 * 60 * 60_000;

/**
 * What hub-jobs must ask the hub, from the current truth: does anyone follow
 * the channel, and what the row says. Safe whatever the order or number of
 * events that led here, so duplicates and late retries do no harm.
 */
export function planHubAction(
  followed: boolean,
  hub: HubSubscription | undefined,
  now: Date
): HubAction {
  if (followed) return isHealthy(hub, now) ? 'none' : 'subscribe';
  if (!hub || hub.status === 'unsubscribed') return 'none';
  return 'unsubscribe';
}

/**
 * For user-sync, on a channel still followed: does it need a hub-jobs run?
 * A request younger than RETRY_AFTER_MINUTES is left alone, so pressing
 * Sync twice does not ask the hub twice.
 */
export function needsHubRepair(
  hub: HubSubscription | undefined,
  now: Date
): boolean {
  if (isHealthy(hub, now)) return false;
  if (hub?.status === 'subscribing' && hub.requestedAt) {
    const age = now.getTime() - Date.parse(hub.requestedAt);
    if (age < RETRY_AFTER_MINUTES * 60_000) return false;
  }
  return true;
}

/** Subscribed, with more than RENEW_BEFORE_DAYS of lease left. */
function isHealthy(hub: HubSubscription | undefined, now: Date): boolean {
  if (hub?.status !== 'subscribed' || !hub.leaseExpiresAt) return false;
  const left = Date.parse(hub.leaseExpiresAt) - now.getTime();
  return left > RENEW_BEFORE_DAYS * DAY_MS;
}

/** The lease end the hub granted, from hub.lease_seconds. */
export function leaseEnd(now: Date, leaseSeconds: number): string {
  return new Date(now.getTime() + leaseSeconds * 1000).toISOString();
}
