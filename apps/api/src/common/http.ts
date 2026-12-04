import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import type { z } from 'zod';

export function jsonReturn(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  };
}

export function noContent() {
  return { statusCode: 204 };
}

/** A status with no body: 202 accepted, 404 not found... */
export function emptyReturn(statusCode: number) {
  return { statusCode };
}

/**
 * Plain text, sent byte for byte. nosniff stops a browser from guessing
 * another type from the content.
 */
export function textReturn(statusCode: number, body: string) {
  return {
    statusCode,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'x-content-type-options': 'nosniff'
    },
    body
  };
}

/**
 * The exact bytes the caller sent. API Gateway base64-encodes the body when
 * it considers its content type binary, and says so in isBase64Encoded.
 */
export function rawBody(
  event: Pick<APIGatewayProxyEventV2, 'body' | 'isBase64Encoded'>
): Buffer {
  const body = event.body ?? '';
  return event.isBase64Encoded
    ? Buffer.from(body, 'base64')
    : Buffer.from(body, 'utf8');
}

/**
 * The request body, checked against the schema. Undefined when there is no
 * body, it is not JSON, or it does not match: the caller answers 400.
 */
export function parseBody<T>(
  event: Pick<APIGatewayProxyEventV2, 'body' | 'isBase64Encoded'>,
  schema: z.ZodType<T>
): T | undefined {
  if (!event.body) return undefined;
  const text = rawBody(event).toString('utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  const result = schema.safeParse(parsed);
  return result.success ? result.data : undefined;
}
