// HTTP only: read the request, call one use case, shape the response.
import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda';
import { SaveProgressRequest } from '@agreg/shared';
import { jsonReturn, parseBody } from '../../common/http';
import { saveProgress } from '../application/save-progress';
import { getProgressConfig } from '../config';
import {
  InvalidProgressError,
  ItemNotFoundError,
  ProgressError
} from '../domain/errors';
import { itemIdOf } from '../domain/item-id';

type Event = APIGatewayProxyEventV2WithJWTAuthorizer;

export const handler = async (event: Event) => {
  const userId = event.requestContext.authorizer.jwt.claims['sub'];
  if (typeof userId !== 'string' || !userId) {
    return jsonReturn(401, { error: 'Unauthorized' });
  }

  try {
    return await route(event, userId);
  } catch (error) {
    if (error instanceof ProgressError) {
      return jsonReturn(statusOf(error), { error: error.message });
    }
    console.error('progress request failed', {
      routeKey: event.routeKey,
      requestId: event.requestContext.requestId,
      error:
        error instanceof Error ? `${error.name}: ${error.message}` : 'unknown'
    });
    return jsonReturn(500, { error: 'Internal error.' });
  }
};

async function route(event: Event, userId: string) {
  switch (event.routeKey) {
    case 'PUT /progress/{source}/{externalId}': {
      const itemId = itemIdOf(
        event.pathParameters?.['source'],
        event.pathParameters?.['externalId']
      );
      if (!itemId) throw new ItemNotFoundError();
      const body = parseBody(event, SaveProgressRequest);
      if (!body) throw new InvalidProgressError();

      const { tableName } = getProgressConfig();
      return jsonReturn(
        200,
        await saveProgress(tableName, userId, itemId, body)
      );
    }

    default:
      return jsonReturn(404, { error: 'Not found.' });
  }
}

/** 404 unknown item, 400 bad body. */
function statusOf(error: ProgressError) {
  if (error instanceof ItemNotFoundError) return 404;
  return 400;
}
