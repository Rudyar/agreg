import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sendJson } from '../../../../src/common/infrastructure/sqs';
import { getItems } from '../../../../src/feed/infrastructure/items-repository';
import { handler } from '../../../../src/library/entrypoints/library-handler';
import { getCollection } from '../../../../src/library/infrastructure/collections-repository';
import {
  forgetLibrarySync,
  getLibrarySync,
  queueLibrarySync
} from '../../../../src/library/infrastructure/library-sync-repository';
import { getProgress } from '../../../../src/progress/infrastructure/progress-repository';
import { getConnection } from '../../../../src/youtube/connection/infrastructure/connection-repository';

vi.mock('../../../../src/common/infrastructure/sqs', () => ({
  sendJson: vi.fn()
}));
vi.mock('../../../../src/feed/infrastructure/items-repository', () => ({
  getItems: vi.fn()
}));
vi.mock(
  '../../../../src/library/infrastructure/collections-repository',
  () => ({ getCollection: vi.fn(), listCollections: vi.fn() })
);
vi.mock(
  '../../../../src/library/infrastructure/library-sync-repository',
  () => ({
    queueLibrarySync: vi.fn(),
    forgetLibrarySync: vi.fn(),
    getLibrarySync: vi.fn()
  })
);
vi.mock('../../../../src/progress/infrastructure/progress-repository', () => ({
  getProgress: vi.fn()
}));
vi.mock(
  '../../../../src/youtube/connection/infrastructure/connection-repository',
  () => ({ getConnection: vi.fn() })
);

const QUEUE_URL = 'https://sqs.example/playlists-sync';
process.env['TABLE_NAME'] = 'table';
process.env['PLAYLISTS_SYNC_QUEUE_URL'] = QUEUE_URL;

type Event = APIGatewayProxyEventV2WithJWTAuthorizer;

function request(
  routeKey: string,
  extra: Partial<Pick<Event, 'pathParameters' | 'queryStringParameters'>> = {}
) {
  const event = {
    routeKey,
    ...extra,
    requestContext: {
      requestId: 'r1',
      authorizer: { jwt: { claims: { sub: 'u1' } } }
    }
  } as unknown as Event;
  return handler(event);
}

const itemsRoute = 'GET /library/collections/{source}/{externalId}/items';

const stored = {
  collectionId: 'youtube#PL1',
  source: 'youtube' as const,
  title: 'Learn',
  privacy: 'private' as const,
  position: 0,
  itemIds: ['youtube#a', 'youtube#b'],
  unavailableCount: 0,
  syncedAt: '2026-12-07T10:00:00.000Z'
};

const item = (itemId: string) => ({
  itemId,
  source: 'youtube' as const,
  creatorId: 'youtube#UC1',
  creatorTitle: 'Channel',
  title: itemId,
  publishedAt: '2026-12-01T10:00:00.000Z',
  durationSeconds: 300
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getProgress).mockResolvedValue(new Map());
  vi.mocked(getConnection).mockResolvedValue({
    status: 'connected',
    channelId: 'UC0',
    channelTitle: 'Me',
    connectedAt: '2026-12-01T00:00:00Z'
  });
});

describe('library handler', () => {
  it('returns a page of a collection in its order', async () => {
    vi.mocked(getCollection).mockResolvedValue(stored);
    vi.mocked(getItems).mockResolvedValue(
      new Map([
        ['youtube#b', item('youtube#b')],
        ['youtube#a', item('youtube#a')]
      ])
    );
    const response = await request(itemsRoute, {
      pathParameters: { source: 'youtube', externalId: 'PL1' }
    });
    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      collection: { itemCount: number };
      items: { id: string }[];
      nextCursor: string | null;
    };
    expect(body.items.map(entry => entry.id)).toEqual([
      'youtube#a',
      'youtube#b'
    ]);
    expect(body.collection.itemCount).toBe(2);
    expect(body.nextCursor).toBeNull();
    expect(getCollection).toHaveBeenCalledWith('table', 'u1', 'youtube#PL1');
  });

  it('adds the progress of the items the user opened', async () => {
    vi.mocked(getCollection).mockResolvedValue(stored);
    vi.mocked(getItems).mockResolvedValue(
      new Map([
        ['youtube#a', item('youtube#a')],
        ['youtube#b', item('youtube#b')]
      ])
    );
    vi.mocked(getProgress).mockResolvedValue(
      new Map([
        [
          'youtube#b',
          {
            itemId: 'youtube#b',
            positionSeconds: 120,
            watched: false,
            updatedAt: '2026-12-07T10:00:00.000Z'
          }
        ]
      ])
    );
    const response = await request(itemsRoute, {
      pathParameters: { source: 'youtube', externalId: 'PL1' }
    });
    const body = JSON.parse(response.body) as {
      items: { id: string; progress?: { positionSeconds: number } }[];
    };
    expect(body.items[0]?.progress).toBeUndefined();
    expect(body.items[1]?.progress?.positionSeconds).toBe(120);
    expect(getProgress).toHaveBeenCalledWith('table', 'u1', [
      'youtube#a',
      'youtube#b'
    ]);
  });

  it('answers 404 for an odd id without reading the table', async () => {
    const response = await request(itemsRoute, {
      pathParameters: { source: 'youtube', externalId: 'PL#1' }
    });
    expect(response.statusCode).toBe(404);
    expect(getCollection).not.toHaveBeenCalled();
  });

  it('answers 404 for a collection of nobody', async () => {
    vi.mocked(getCollection).mockResolvedValue(null);
    const response = await request(itemsRoute, {
      pathParameters: { source: 'youtube', externalId: 'PL1' }
    });
    expect(response.statusCode).toBe(404);
  });

  it('answers 400 for a bad cursor', async () => {
    vi.mocked(getCollection).mockResolvedValue(stored);
    const response = await request(itemsRoute, {
      pathParameters: { source: 'youtube', externalId: 'PL1' },
      queryStringParameters: { cursor: 'abc' }
    });
    expect(response.statusCode).toBe(400);
  });

  it('queues a refresh', async () => {
    vi.mocked(queueLibrarySync).mockResolvedValue(true);
    const response = await request('POST /library/refresh');
    expect(response.statusCode).toBe(202);
    expect(sendJson).toHaveBeenCalledWith(QUEUE_URL, { userId: 'u1' });
  });

  it('does not queue a second refresh while one runs', async () => {
    vi.mocked(queueLibrarySync).mockResolvedValue(false);
    vi.mocked(getLibrarySync).mockResolvedValue({
      status: 'running',
      expiresAt: '2999-01-01T00:00:00.000Z'
    });
    const response = await request('POST /library/refresh');
    expect(response.statusCode).toBe(202);
    expect(JSON.parse(response.body)).toEqual({ status: 'running' });
    expect(sendJson).not.toHaveBeenCalled();
  });

  it('frees the refresh when the message cannot be sent', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(queueLibrarySync).mockResolvedValue(true);
    vi.mocked(sendJson).mockRejectedValue(new Error('SQS down'));
    const response = await request('POST /library/refresh');
    expect(response.statusCode).toBe(500);
    expect(forgetLibrarySync).toHaveBeenCalledWith('table', 'u1');
  });

  it('answers 409 when YouTube is not connected', async () => {
    vi.mocked(getConnection).mockResolvedValue(null);
    const response = await request('POST /library/refresh');
    expect(response.statusCode).toBe(409);
    expect(queueLibrarySync).not.toHaveBeenCalled();
  });
});
