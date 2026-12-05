// SQS only: read each message, run the use case, report failures so SQS
// retries just those messages (reportBatchItemFailures).
import type { SQSBatchResponse, SQSEvent } from 'aws-lambda';
import { getHubJobsConfig } from '../../config';
import { parseHubJobMessage } from '../../domain/queue-messages';
import { runHubJob } from '../application/run-hub-job';

export const handler = async (event: SQSEvent): Promise<SQSBatchResponse> => {
  const config = getHubJobsConfig();
  const failures: SQSBatchResponse['batchItemFailures'] = [];

  for (const record of event.Records) {
    try {
      const { channelId, change } = parseHubJobMessage(record.body);
      await runHubJob(config, channelId, change);
    } catch (error) {
      console.error('hub job failed', {
        messageId: record.messageId,
        receiveCount: record.attributes.ApproximateReceiveCount,
        error:
          error instanceof Error ? `${error.name}: ${error.message}` : 'unknown'
      });
      failures.push({ itemIdentifier: record.messageId });
    }
  }

  return { batchItemFailures: failures };
};
