// HTTP only: read the request, call one use case, shape the response.
import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from 'aws-lambda';
import { jsonReturn } from '../../common/http';
import { readFeed } from '../application/read-feed';
import { getFeedConfig } from '../config';
import { InvalidCursorError } from '../domain/errors';

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer =
  async event => {
    const userId = event.requestContext.authorizer.jwt.claims['sub'];
    if (typeof userId !== 'string' || !userId) {
      return jsonReturn(401, { error: 'Unauthorized' });
    }

    try {
      const { tableName } = getFeedConfig();
      const cursor = event.queryStringParameters?.['cursor'];
      return jsonReturn(200, await readFeed(tableName, userId, cursor));
    } catch (error) {
      if (error instanceof InvalidCursorError) {
        return jsonReturn(400, { error: error.message });
      }
      console.error('feed read failed', {
        requestId: event.requestContext.requestId,
        error:
          error instanceof Error ? `${error.name}: ${error.message}` : 'unknown'
      });
      return jsonReturn(500, { error: 'Internal error.' });
    }
  };
