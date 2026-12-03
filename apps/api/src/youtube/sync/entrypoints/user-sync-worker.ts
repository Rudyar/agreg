// SQS only: read each message, run the use case, report failures so SQS
// retries just those messages (reportBatchItemFailures).
import type { SQSBatchResponse, SQSEvent } from 'aws-lambda';
import { getUserSyncConfig } from '../../config';
import { parseUserSyncMessage } from '../../domain/queue-messages';
import { runUserSync } from '../application/run-user-sync';

export const handler = async (event: SQSEvent): Promise<SQSBatchResponse> => {
  const config = getUserSyncConfig();
  const failures: SQSBatchResponse['batchItemFailures'] = [];

  for (const record of event.Records) {
    try {
      const { userId } = parseUserSyncMessage(record.body);
      await runUserSync(config, userId);
    } catch (error) {
      console.error('user sync failed', {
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
