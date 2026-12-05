// GET /youtube/webhook: the hub checks that we asked for a (un)subscription.
// We answer yes only if the creator row says we did, and record the result
// in the same write (a conditional UpdateItem).
import type { WebhookConfig } from '../../config';
import { leaseEnd } from '../../domain/hub-subscription';
import {
  answerVerification,
  type VerificationAnswer,
  type VerificationQuery
} from '../domain/verification';
import {
  confirmSubscribed,
  confirmUnsubscribed,
  markHubDenied
} from '../infrastructure/hub-subscriptions-repository';

/** Throws only when DynamoDB fails: the webhook answers 500. */
export async function verifySubscription(
  config: Pick<WebhookConfig, 'tableName'>,
  query: VerificationQuery,
  now = new Date()
): Promise<VerificationAnswer> {
  const answer = answerVerification(query);
  const table = config.tableName;

  if (answer.kind === 'denied') {
    if (answer.channelId) {
      await markHubDenied(table, answer.channelId, answer.reason, now);
    }
    console.warn('webhook subscription denied by the hub', {
      channelId: answer.channelId,
      reason: answer.reason
    });
    return answer;
  }

  if (answer.kind === 'refuse') {
    console.warn('webhook verification refused: bad request', {
      mode: query['hub.mode'],
      topic: query['hub.topic']
    });
    return answer;
  }

  const recorded =
    answer.mode === 'subscribe'
      ? await confirmSubscribed(
          table,
          answer.channelId,
          answer.leaseSeconds ? leaseEnd(now, answer.leaseSeconds) : undefined,
          now
        )
      : await confirmUnsubscribed(table, answer.channelId, now);

  if (!recorded) {
    // Not asked, or asked the opposite since (a re-follow after an
    // unfollow): refuse, and the hub drops this request.
    console.warn('webhook verification refused: not requested', {
      mode: answer.mode,
      channelId: answer.channelId
    });
    return { kind: 'refuse' };
  }

  // Never log the challenge: it is the hub's proof, not ours to keep.
  console.log('webhook verification accepted', {
    mode: answer.mode,
    channelId: answer.channelId,
    leaseSeconds: answer.leaseSeconds
  });
  return answer;
}
