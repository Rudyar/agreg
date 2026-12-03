// SQS only: read each message, run the use case, report failures so SQS
// retries just those messages (reportBatchItemFailures).
import type { SQSBatchResponse, SQSEvent } from 'aws-lambda';
import { getVideoDetailsConfig } from '../../config';
import { parseVideoDetailsMessage } from '../../domain/queue-messages';
import { GoogleApiError } from '../../infrastructure/google-http';
import { runVideoDetails } from '../application/run-video-details';

export const handler = async (event: SQSEvent): Promise<SQSBatchResponse> => {
  const config = getVideoDetailsConfig();
  const failures: SQSBatchResponse['batchItemFailures'] = [];

  for (const record of event.Records) {
    try {
      await runVideoDetails(config, parseVideoDetailsMessage(record.body));
    } catch (error) {
      // quotaExceeded lands here too: after 3 tries the message waits in the
      // dead-letter queue, to be redriven once the quota resets.
      console.error('video details failed', {
        messageId: record.messageId,
        receiveCount: record.attributes.ApproximateReceiveCount,
        error: describe(error)
      });
      failures.push({ itemIdentifier: record.messageId });
    }
  }

  return { batchItemFailures: failures };
};

function describe(error: unknown) {
  if (error instanceof GoogleApiError) return `${error.status} ${error.code}`;
  return error instanceof Error ? `${error.name}: ${error.message}` : 'unknown';
}
