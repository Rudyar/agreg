// SQS only: read each message, run the use case, report failures so SQS
// retries just those messages (reportBatchItemFailures).
import type { SQSBatchResponse, SQSEvent } from 'aws-lambda';
import { getPlaylistsSyncConfig } from '../../config';
import { parsePlaylistsSyncMessage } from '../../domain/queue-messages';
import { runPlaylistsSync } from '../application/run-playlists-sync';

export const handler = async (event: SQSEvent): Promise<SQSBatchResponse> => {
  const config = getPlaylistsSyncConfig();
  const failures: SQSBatchResponse['batchItemFailures'] = [];

  for (const record of event.Records) {
    try {
      const { userId } = parsePlaylistsSyncMessage(record.body);
      await runPlaylistsSync(config, userId);
    } catch (error) {
      console.error('playlists sync failed', {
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
