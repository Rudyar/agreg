// The hub's verification GET: before it delivers anything, the hub asks the
// callback to echo a challenge. No secret is involved: a subscription made
// by someone else is harmless, its pushes fail the signature check.
import { ChannelId } from '../../domain/ids';

export type VerificationQuery = Record<string, string | undefined>;

export type VerificationAnswer =
  | {
      kind: 'accept';
      mode: 'subscribe' | 'unsubscribe';
      channelId: string;
      /** Echoed byte for byte as the response body. */
      challenge: string;
      /** Only sent on subscribe: how long the hub keeps the subscription. */
      leaseSeconds?: number;
    }
  /** The hub refused or dropped a subscription. */
  | { kind: 'denied'; channelId?: string; reason?: string }
  /** Anything else: answered 404, the spec's refusal. */
  | { kind: 'refuse' };

const FEED_HOST = 'www.youtube.com';
const FEED_HOSTS = new Set([FEED_HOST, 'youtube.com']);
const FEED_PATH = '/xml/feeds/videos.xml';
const MAX_CHALLENGE_LENGTH = 512;

/** Pure: what to answer to a verification GET. */
export function answerVerification(
  query: VerificationQuery
): VerificationAnswer {
  const mode = query['hub.mode'];
  const channelId = channelOfTopic(query['hub.topic']);

  if (mode === 'denied') {
    return {
      kind: 'denied',
      ...(channelId ? { channelId } : {}),
      ...(query['hub.reason'] ? { reason: query['hub.reason'] } : {})
    };
  }

  const challenge = query['hub.challenge'];
  if (
    (mode !== 'subscribe' && mode !== 'unsubscribe') ||
    !channelId ||
    !challenge ||
    challenge.length > MAX_CHALLENGE_LENGTH
  ) {
    return { kind: 'refuse' };
  }

  const leaseSeconds = Number(query['hub.lease_seconds']);
  return {
    kind: 'accept',
    mode,
    channelId,
    challenge,
    ...(Number.isInteger(leaseSeconds) && leaseSeconds > 0
      ? { leaseSeconds }
      : {})
  };
}

/** The channel of a YouTube feed URL, or undefined for any other URL. */
export function channelOfTopic(topic: string | undefined): string | undefined {
  if (!topic) return undefined;
  let url: URL;
  try {
    url = new URL(topic);
  } catch {
    return undefined;
  }
  if (!FEED_HOSTS.has(url.hostname) || url.pathname !== FEED_PATH) {
    return undefined;
  }
  const channelId = url.searchParams.get('channel_id');
  return ChannelId.safeParse(channelId).success && channelId
    ? channelId
    : undefined;
}

/**
 * The feed URL of a channel, the topic we subscribe to. channelOfTopic above
 * reads it back from the hub's verification.
 */
export function channelFeedUrl(channelId: string): string {
  return `https://${FEED_HOST}${FEED_PATH}?channel_id=${channelId}`;
}
