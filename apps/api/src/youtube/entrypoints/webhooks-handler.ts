import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { emptyReturn, rawBody, textReturn } from '../../common/http';
import { getWebhookConfig } from '../config';
import { receivePush } from '../webhook/application/receive-push';
import { verifySubscription } from '../webhook/application/verify-subscription';

/** A real push is 1 to 2 KB. */
const MAX_BODY_BYTES = 64 * 1024;

export const handler = async (event: APIGatewayProxyEventV2) => {
  switch (event.routeKey) {
    case 'GET /youtube/webhook':
      return verify(event);
    case 'POST /youtube/webhook':
      return push(event);
    default:
      return emptyReturn(404);
  }
};

async function verify(event: APIGatewayProxyEventV2) {
  let answer;
  try {
    answer = await verifySubscription(
      getWebhookConfig(),
      event.queryStringParameters ?? {}
    );
  } catch (error) {
    console.error('webhook verification failed', {
      error:
        error instanceof Error ? `${error.name}: ${error.message}` : 'unknown'
    });
    // The hub retries a verification that failed on our side.
    return emptyReturn(500);
  }

  switch (answer.kind) {
    case 'accept':
      // The exact challenge, as plain text: JSON would add quotes and the
      // hub would count the verification as failed.
      return textReturn(200, answer.challenge);
    case 'denied':
      return emptyReturn(200);
    case 'refuse':
      return emptyReturn(404);
  }
}

async function push(event: APIGatewayProxyEventV2) {
  // The signature covers these exact bytes, decoded from base64 if needed.
  const raw = rawBody(event);
  if (raw.length > MAX_BODY_BYTES) {
    console.warn('webhook push refused: too big', { bytes: raw.length });
    return emptyReturn(413);
  }

  try {
    const result = await receivePush(
      getWebhookConfig(),
      raw,
      event.headers['x-hub-signature']
    );
    console.log('webhook push done', {
      outcome: result.outcome,
      isBase64Encoded: event.isBase64Encoded
    });
    // 202 even when ignored: a forger learns nothing, the hub stops retrying.
    return emptyReturn(202);
  } catch (error) {
    console.error('webhook push failed', {
      error:
        error instanceof Error ? `${error.name}: ${error.message}` : 'unknown'
    });
    // The only answer that makes the hub try again.
    return emptyReturn(500);
  }
}
