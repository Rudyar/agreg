// POST /youtube/webhook: a push from the hub. Check the signature, read the
// video ids, hand them to video-details. The webhook never calls YouTube
// and never touches DynamoDB: video-details does the slow, safe part.
import { sendJsonBatch } from '../../../common/infrastructure/sqs';
import { getSecureParameter } from '../../../common/infrastructure/ssm';
import type { WebhookConfig } from '../../config';
import { toVideoDetailsMessages } from '../../domain/queue-messages';
import { verifySignature } from '../domain/hub-signature';
import { parsePushFeed } from '../domain/push-feed';

export type PushOutcome =
  | { outcome: 'queued'; videoIds: string[] }
  | { outcome: 'ignored'; reason: 'bad-signature' | 'no-video' };

/**
 * Throws only when SQS refuses the message: the handler then answers 500
 * and the hub sends the push again later.
 */
export async function receivePush(
  config: WebhookConfig,
  raw: Buffer,
  signature: string | undefined
): Promise<PushOutcome> {
  // The secret is used as is, as text: it is exactly the hub.secret we
  // gave the hub, never base64-decoded.
  const secret = await getSecureParameter(config.secretParam);
  if (!verifySignature(signature, secret, raw)) {
    // A forgery or a subscription someone else made: drop it quietly.
    console.warn('webhook push ignored: bad signature', {
      hasSignature: Boolean(signature)
    });
    return { outcome: 'ignored', reason: 'bad-signature' };
  }

  const { videoIds, deletedVideoIds } = parsePushFeed(raw.toString('utf8'));
  if (videoIds.length === 0) {
    // Deletions are only logged for now (open question in the guide).
    console.log('webhook push ignored: no video', { deletedVideoIds });
    return { outcome: 'ignored', reason: 'no-video' };
  }

  // No backfill user: a push is for every follower, which is what the
  // fan-out does for a new Item. A known Item only gets its title refreshed.
  await sendJsonBatch(
    config.videoDetailsQueueUrl,
    toVideoDetailsMessages(videoIds)
  );
  console.log('webhook push queued', { videoIds });
  return { outcome: 'queued', videoIds };
}
