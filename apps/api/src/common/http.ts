import type { APIGatewayProxyEventV2 } from 'aws-lambda';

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

/** The JSON object in the request body, or undefined if there is none. */
export function parseJsonBody(
  event: Pick<APIGatewayProxyEventV2, 'body' | 'isBase64Encoded'>
): Record<string, unknown> | undefined {
  if (!event.body) return undefined;
  try {
    // API Gateway may base64-encode the body, depending on its content type.
    const text = event.isBase64Encoded
      ? Buffer.from(event.body, 'base64').toString('utf8')
      : event.body;
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' &&
      parsed !== null &&
      !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}
