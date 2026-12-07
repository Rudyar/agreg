// HTTP only: read the request, call one use case, shape the response.
import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda';
import { jsonReturn } from '../../common/http';
import {
  readCollectionItems,
  readCollections
} from '../application/read-library';
import { requestRefresh } from '../application/request-refresh';
import { getLibraryConfig } from '../config';
import { collectionIdOf } from '../domain/collection';
import {
  CollectionNotFoundError,
  InvalidCursorError,
  LibraryError
} from '../domain/errors';

type Event = APIGatewayProxyEventV2WithJWTAuthorizer;

export const handler = async (event: Event) => {
  const userId = event.requestContext.authorizer.jwt.claims['sub'];
  if (typeof userId !== 'string' || !userId) {
    return jsonReturn(401, { error: 'Unauthorized' });
  }

  try {
    return await route(event, userId);
  } catch (error) {
    if (error instanceof LibraryError) {
      return jsonReturn(statusOf(error), { error: error.message });
    }
    console.error('library request failed', {
      routeKey: event.routeKey,
      requestId: event.requestContext.requestId,
      error:
        error instanceof Error ? `${error.name}: ${error.message}` : 'unknown'
    });
    return jsonReturn(500, { error: 'Internal error.' });
  }
};

async function route(event: Event, userId: string) {
  const config = getLibraryConfig();

  switch (event.routeKey) {
    case 'GET /library/collections':
      return jsonReturn(200, await readCollections(config.tableName, userId));

    case 'GET /library/collections/{source}/{externalId}/items': {
      const collectionId = collectionIdOf(
        event.pathParameters?.['source'],
        event.pathParameters?.['externalId']
      );
      if (!collectionId) throw new CollectionNotFoundError();
      const cursor = event.queryStringParameters?.['cursor'];
      return jsonReturn(
        200,
        await readCollectionItems(
          config.tableName,
          userId,
          collectionId,
          cursor
        )
      );
    }

    case 'POST /library/refresh':
      // 202: accepted, the work happens later in the playlists-sync worker.
      return jsonReturn(202, await requestRefresh(config, userId));

    default:
      return jsonReturn(404, { error: 'Not found.' });
  }
}

/** 404 unknown collection, 400 bad cursor, 409 connection not usable. */
function statusOf(error: LibraryError) {
  if (error instanceof CollectionNotFoundError) return 404;
  if (error instanceof InvalidCursorError) return 400;
  return 409;
}
