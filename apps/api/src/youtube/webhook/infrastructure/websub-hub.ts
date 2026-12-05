// Google's WebSub hub, the only one YouTube publishes to. We ask it to
// subscribe or unsubscribe a channel feed; it answers 202 at once and
// confirms later with a GET on the webhook (hub.verify=async).
const HUB_URL = 'https://pubsubhubbub.appspot.com/subscribe';

const TIMEOUT_MS = 5000;

/** The hub answered anything but 202 or 204. */
export class HubRequestError extends Error {
  readonly status: number;

  constructor(status: number, detail: string) {
    super(`Hub answered ${status}${detail ? `: ${detail}` : ''}`);
    this.name = 'HubRequestError';
    this.status = status;
  }
}

export type HubRequest = {
  /** The channel's feed URL. */
  topic: string;
  /** Our webhook URL. */
  callback: string;
  /** The key the hub signs pushes with. Never logged. */
  secret: string;
};

/**
 * Throws on any answer but 202 (accepted, verified later) or 204 (verified
 * already): a 4xx is a bug on our side, a 429 or 5xx is worth a retry, and
 * the SQS retries and DLQ handle both.
 */
export async function requestHub(
  mode: 'subscribe' | 'unsubscribe',
  request: HubRequest
): Promise<void> {
  const response = await fetch(HUB_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      'hub.mode': mode,
      'hub.topic': request.topic,
      'hub.callback': request.callback,
      'hub.verify': 'async',
      'hub.secret': request.secret
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (response.status === 202 || response.status === 204) return;

  // The hub explains refusals in plain text. Cut: it is for the logs only.
  const detail = (await response.text().catch(() => '')).trim().slice(0, 200);
  throw new HubRequestError(response.status, detail);
}
