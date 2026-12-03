// HTTP only: read the request, call one use case, shape the response.
import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda';
import {
  CompleteConnectRequest,
  StartConnectRequest,
  type StartConnectResponse
} from '@agreg/shared';
import { jsonReturn, noContent, parseBody } from '../../common/http';
import {
  completeConnection,
  startConnection
} from '../connection/application/connect';
import { getConnectionStatus } from '../connection/application/connection-status';
import { disconnect } from '../connection/application/disconnect';
import { getYouTubeConfig } from '../config';
import {
  CodeRejectedError,
  InvalidOAuthStateError,
  RedirectUriNotAllowedError,
  YouTubeError
} from '../domain/errors';
import { GoogleApiError } from '../infrastructure/google-http';
import { listMySubscriptions } from '../sync/application/list-followed-channels';
import { getSyncStatus, requestSync } from '../sync/application/request-sync';

type Event = APIGatewayProxyEventV2WithJWTAuthorizer;

export const handler = async (event: Event) => {
  const userId = event.requestContext.authorizer.jwt.claims['sub'];
  if (typeof userId !== 'string' || !userId) {
    return jsonReturn(401, { error: 'Unauthorized' });
  }

  try {
    return await route(event, userId);
  } catch (error) {
    if (error instanceof YouTubeError) {
      return jsonReturn(statusOf(error), { error: error.message });
    }
    // Never log the error object itself: it could carry a code or a token.
    console.error('youtube request failed', {
      routeKey: event.routeKey,
      userId,
      error: describe(error)
    });
    return jsonReturn(500, { error: 'Internal error.' });
  }
};

async function route(event: Event, userId: string) {
  const config = getYouTubeConfig();

  switch (event.routeKey) {
    case 'POST /youtube/connect': {
      const request = parseBody(event, StartConnectRequest);
      if (!request) {
        return jsonReturn(400, { error: 'Missing redirect URI.' });
      }
      const body: StartConnectResponse = {
        authUrl: await startConnection(config, userId, request.redirectUri)
      };
      return jsonReturn(200, body);
    }

    case 'POST /youtube/callback': {
      const request = parseBody(event, CompleteConnectRequest);
      if (!request) {
        return jsonReturn(400, { error: 'Missing code or state.' });
      }
      return jsonReturn(200, await completeConnection(config, userId, request));
    }

    case 'GET /youtube/connection':
      return jsonReturn(200, await getConnectionStatus(config, userId));

    case 'DELETE /youtube/connection':
      await disconnect(config, userId);
      return noContent();

    case 'GET /youtube/subscriptions':
      return jsonReturn(200, await listMySubscriptions(config, userId));

    case 'POST /youtube/sync':
      // 202: accepted, the work happens later in the user-sync worker.
      return jsonReturn(202, await requestSync(config, userId));

    case 'GET /youtube/sync':
      return jsonReturn(200, await getSyncStatus(config, userId));

    default:
      return jsonReturn(404, { error: 'Not found.' });
  }
}

/** 400: the request itself is wrong. 409: the connection is not usable. */
function statusOf(error: YouTubeError) {
  if (
    error instanceof RedirectUriNotAllowedError ||
    error instanceof InvalidOAuthStateError ||
    error instanceof CodeRejectedError
  ) {
    return 400;
  }
  return 409;
}

function describe(error: unknown) {
  if (error instanceof GoogleApiError) return `${error.status} ${error.code}`;
  return error instanceof Error ? `${error.name}: ${error.message}` : 'unknown';
}
