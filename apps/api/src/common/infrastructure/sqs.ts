import {
  SQSClient,
  SendMessageBatchCommand,
  SendMessageCommand
} from '@aws-sdk/client-sqs';
import { backoff, chunk } from '../async';

const client = new SQSClient({});

/** SendMessageBatch accepts at most 10 messages per call. */
const BATCH_SIZE = 10;
const MAX_ATTEMPTS = 3;

/** Sends one JSON message. The body is the contract: keep it small. */
export async function sendJson(queueUrl: string, body: unknown): Promise<void> {
  await client.send(
    new SendMessageCommand({
      QueueUrl: queueUrl,
      MessageBody: JSON.stringify(body)
    })
  );
}

/** Sends many JSON messages, 10 per call. Failed entries are sent again. */
export async function sendJsonBatch(
  queueUrl: string,
  bodies: unknown[]
): Promise<void> {
  for (const group of chunk(bodies, BATCH_SIZE)) {
    let pending = group.map((body, index) => ({
      Id: String(index),
      MessageBody: JSON.stringify(body)
    }));
    for (let attempt = 1; pending.length > 0; attempt++) {
      if (attempt > MAX_ATTEMPTS) {
        throw new Error(`${pending.length} messages could not be sent`);
      }
      if (attempt > 1) await backoff(attempt);
      const result = await client.send(
        new SendMessageBatchCommand({ QueueUrl: queueUrl, Entries: pending })
      );
      const failed = new Set((result.Failed ?? []).map(entry => entry.Id));
      pending = pending.filter(entry => failed.has(entry.Id));
    }
  }
}
