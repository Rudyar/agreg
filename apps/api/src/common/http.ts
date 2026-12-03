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

/**
 * The request body, checked against the schema. Undefined when there is no
 * body, it is not JSON, or it does not match: the caller answers 400.
 */
export function parseBody<T>(
  event: Pick<APIGatewayProxyEventV2, 'body' | 'isBase64Encoded'>,
  schema: z.ZodType<T>
): T | undefined {
  if (!event.body) return undefined;
  // API Gateway may base64-encode the body, depending on its content type.
  const text = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  const result = schema.safeParse(parsed);
  return result.success ? result.data : undefined;
}
