import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from 'aws-lambda';
import type { FeedResponse } from '@agreg/shared';
import { readFeedPage, type FeedKey } from '../repository/feed';

const MAX_CURSOR_LENGTH = 512;

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer =
  async event => {
    try {
      const tableName = process.env['TABLE_NAME'];
      const userId = event.requestContext.authorizer.jwt.claims[
        'sub'
      ] as string;

      if (!tableName) throw new Error('TABLE_NAME or User_ID not set');

      if (!userId) {
        return jsonReturn(401, { error: 'Unauthorized' });
      }

      console.log('API GW Request Id', event.requestContext.requestId);

      const cursorValue = event.queryStringParameters?.['cursor'];
      const startKey = cursorValue
        ? decodeCursor(cursorValue, userId)
        : undefined;
      if (cursorValue && !startKey)
        return jsonReturn(400, { error: 'Invalid feed cursor.' });

      const page = await readFeedPage(tableName, userId, startKey);
      const body: FeedResponse = {
        items: page.items,
        nextCursor: page.nextKey ? encodeCursor(page.nextKey) : null
      };
      return jsonReturn(200, body);
    } catch (error) {
      console.error('feed-read failed', error);
      return jsonReturn(500, { error: 'Internal error.' });
    }
  };

function jsonReturn(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  };
}

function encodeCursor(key: FeedKey) {
  return Buffer.from(JSON.stringify(key)).toString('base64url');
}

function decodeCursor(value: string, userId: string): FeedKey | undefined {
  if (value.length > MAX_CURSOR_LENGTH) return undefined;
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(value, 'base64url').toString('utf8')
    );
    if (typeof parsed !== 'object' || parsed === null) return undefined;
    const keys = Object.keys(parsed);
    if (keys.length !== 2) return undefined;
    const { PK, SK } = parsed as Record<string, unknown>;
    if (typeof PK !== 'string' || typeof SK !== 'string') return undefined;
    if (PK !== `USER#${userId}` || !SK.startsWith('FEED#')) return undefined;
    return { PK, SK };
  } catch {
    return undefined;
  }
}
