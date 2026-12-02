import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';

const client = new SQSClient({});

/** Sends one JSON message. The body is the contract: keep it small. */
export async function sendJson(queueUrl: string, body: unknown): Promise<void> {
  await client.send(
    new SendMessageCommand({
      QueueUrl: queueUrl,
      MessageBody: JSON.stringify(body)
    })
  );
}
