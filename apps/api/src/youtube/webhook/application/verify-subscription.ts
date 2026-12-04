// GET /youtube/webhook: the hub checks that we asked for a subscription.
import {
  answerVerification,
  type VerificationAnswer,
  type VerificationQuery
} from '../domain/verification';

export function verifySubscription(
  query: VerificationQuery
): VerificationAnswer {
  const answer = answerVerification(query);

  // Never log the challenge: it is the hub's proof, not ours to keep.
  if (answer.kind === 'accept') {
    console.log('webhook verification accepted', {
      mode: answer.mode,
      channelId: answer.channelId,
      leaseSeconds: answer.leaseSeconds
    });
  } else if (answer.kind === 'denied') {
    console.warn('webhook subscription denied by the hub', {
      channelId: answer.channelId,
      reason: answer.reason
    });
  } else {
    console.warn('webhook verification refused', {
      mode: query['hub.mode'],
      topic: query['hub.topic']
    });
  }
  return answer;
}
