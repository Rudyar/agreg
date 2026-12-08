import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getItems } from '../../../../src/feed/infrastructure/items-repository';
import { handler } from '../../../../src/progress/entrypoints/progress-handler';
import {
  savePosition,
  saveWatched
} from '../../../../src/progress/infrastructure/progress-repository';

vi.mock('../../../../src/feed/infrastructure/items-repository', () => ({
  getItems: vi.fn()
}));
vi.mock('../../../../src/progress/infrastructure/progress-repository', () => ({
  savePosition: vi.fn(),
  saveWatched: vi.fn()
}));

process.env['TABLE_NAME'] = 'table';

type Event = APIGatewayProxyEventV2WithJWTAuthorizer;

const ROUTE = 'PUT /progress/{source}/{externalId}';
const VIDEO = 'dQw4w9WgXcQ';
const ITEM_ID = `youtube#${VIDEO}`;

function request(body: unknown, externalId = VIDEO) {
  const event = {
    routeKey: ROUTE,
    pathParameters: { source: 'youtube', externalId },
    body: body === undefined ? undefined : JSON.stringify(body),
    isBase64Encoded: false,
    requestContext: {
      requestId: 'r1',
      authorizer: { jwt: { claims: { sub: 'u1' } } }
    }
  } as unknown as Event;
  return handler(event);
}

const saved = (positionSeconds: number, watched: boolean) => ({
  itemId: ITEM_ID,
  positionSeconds,
  watched,
  updatedAt: '2026-12-07T10:00:00.000Z'
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getItems).mockResolvedValue(
    new Map([
      [
        ITEM_ID,
        {
          itemId: ITEM_ID,
          source: 'youtube',
          creatorId: 'youtube#UC1',
          creatorTitle: 'Channel',
          title: 'Video',
          publishedAt: '2026-12-01T10:00:00.000Z',
          durationSeconds: 600
        }
      ]
    ])
  );
});

describe('progress handler', () => {
  it('saves a position and returns the stored progress', async () => {
    vi.mocked(savePosition).mockResolvedValue(saved(120, false));
    const response = await request({ positionSeconds: 120.4 });
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({
      positionSeconds: 120,
      watched: false,
      updatedAt: '2026-12-07T10:00:00.000Z'
    });
    expect(savePosition).toHaveBeenCalledWith('table', 'u1', ITEM_ID, {
      positionSeconds: 120,
      markWatched: false
    });
  });

  it('marks watched near the end', async () => {
    vi.mocked(savePosition).mockResolvedValue(saved(590, true));
    await request({ positionSeconds: 590 });
    expect(savePosition).toHaveBeenCalledWith('table', 'u1', ITEM_ID, {
      positionSeconds: 590,
      markWatched: true
    });
  });

  it('answers 404 for a position on an unknown item', async () => {
    vi.mocked(getItems).mockResolvedValue(new Map());
    const response = await request({ positionSeconds: 10 });
    expect(response.statusCode).toBe(404);
    expect(savePosition).not.toHaveBeenCalled();
  });

  it('toggles watched without reading the item', async () => {
    vi.mocked(saveWatched).mockResolvedValue(saved(0, false));
    const response = await request({ watched: false });
    expect(response.statusCode).toBe(200);
    expect(saveWatched).toHaveBeenCalledWith('table', 'u1', ITEM_ID, {
      watched: false,
      positionSeconds: 0
    });
    expect(getItems).not.toHaveBeenCalled();
  });

  it('answers 400 for a body that is neither', async () => {
    for (const body of [
      undefined,
      {},
      { positionSeconds: -1 },
      { positionSeconds: 10, watched: true },
      { watched: 'yes' }
    ]) {
      const response = await request(body);
      expect(response.statusCode).toBe(400);
    }
    expect(savePosition).not.toHaveBeenCalled();
    expect(saveWatched).not.toHaveBeenCalled();
  });

  it('answers 404 for an id that cannot be a video', async () => {
    const response = await request({ positionSeconds: 10 }, 'nope');
    expect(response.statusCode).toBe(404);
    expect(getItems).not.toHaveBeenCalled();
  });
});
