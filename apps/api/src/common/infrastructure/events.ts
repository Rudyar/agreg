// Publishing on the EventBridge bus. PutEvents takes at most 10 entries, and
// can accept some and refuse others in the same call: only the refused ones
// are sent again.
import {
  EventBridgeClient,
  PutEventsCommand,
  type PutEventsRequestEntry
} from '@aws-sdk/client-eventbridge';
import { backoff, chunk } from '../async';

const client = new EventBridgeClient({});

/** PutEvents accepts at most 10 entries per call. */
const BATCH_SIZE = 10;
const MAX_ATTEMPTS = 3;

/** One event as the app sees it. detail is sent as JSON. */
export type AppEvent = {
  source: string;
  detailType: string;
  detail: unknown;
};

export async function publishEvents(
  busName: string,
  events: AppEvent[]
): Promise<void> {
  for (const group of chunk(events, BATCH_SIZE)) {
    let pending: PutEventsRequestEntry[] = group.map(event => ({
      EventBusName: busName,
      Source: event.source,
      DetailType: event.detailType,
      Detail: JSON.stringify(event.detail)
    }));
    for (let attempt = 1; pending.length > 0; attempt++) {
      if (attempt > MAX_ATTEMPTS) {
        throw new Error(`${pending.length} events could not be published`);
      }
      if (attempt > 1) await backoff(attempt);
      const result = await client.send(
        new PutEventsCommand({ Entries: pending })
      );
      // Entries answers in the same order as the request; a refused entry
      // carries an ErrorCode instead of an EventId.
      const answers = result.Entries ?? [];
      pending = result.FailedEntryCount
        ? pending.filter((_, index) => Boolean(answers[index]?.ErrorCode))
        : [];
    }
  }
}
