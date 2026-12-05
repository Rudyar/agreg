import { createHmac } from 'node:crypto';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sendJsonBatch } from '../../../../src/common/infrastructure/sqs';
import { handler } from '../../../../src/youtube/entrypoints/webhooks-handler';
import {
  confirmSubscribed,
  confirmUnsubscribed,
  markHubDenied
} from '../../../../src/youtube/webhook/infrastructure/hub-subscriptions-repository';
import { fixture } from '../webhook/fixtures';

vi.mock('../../../../src/common/infrastructure/ssm', () => ({
  getSecureParameter: vi.fn(() => Promise.resolve(SECRET))
}));
vi.mock('../../../../src/common/infrastructure/sqs', () => ({
  sendJsonBatch: vi.fn(() => Promise.resolve())
}));
vi.mock(
  '../../../../src/youtube/webhook/infrastructure/hub-subscriptions-repository',
  () => ({
    confirmSubscribed: vi.fn(),
    confirmUnsubscribed: vi.fn(),
    markHubDenied: vi.fn()
  })
);

const SECRET = 'test-webhook-secret';
const QUEUE_URL = 'https://sqs.example/video-details';
const send = vi.mocked(sendJsonBatch);

process.env['WEBHOOK_SECRET_PARAM_NAME'] = '/agreg/test/youtube/webhook-secret';
process.env['VIDEO_DETAILS_QUEUE_URL'] = QUEUE_URL;
process.env['TABLE_NAME'] = 'test-table';

const sign = (body: Buffer) =>
  `sha1=${createHmac('sha1', SECRET).update(body).digest('hex')}`;

function post(
  body: Buffer,
  signature: string | undefined,
  base64 = false
): APIGatewayProxyEventV2 {
  return {
    routeKey: 'POST /youtube/webhook',
    headers: signature ? { 'x-hub-signature': signature } : {},
    body: base64 ? body.toString('base64') : body.toString('utf8'),
    isBase64Encoded: base64
  } as unknown as APIGatewayProxyEventV2;
}

function get(query: Record<string, string>): APIGatewayProxyEventV2 {
  return {
    routeKey: 'GET /youtube/webhook',
    headers: {},
    queryStringParameters: query,
    isBase64Encoded: false
  } as unknown as APIGatewayProxyEventV2;
}

beforeEach(() => {
  send.mockClear();
  send.mockResolvedValue(undefined);
  vi.mocked(confirmSubscribed).mockReset().mockResolvedValue(true);
  vi.mocked(confirmUnsubscribed).mockReset().mockResolvedValue(true);
  vi.mocked(markHubDenied).mockReset().mockResolvedValue(true);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('POST /youtube/webhook', () => {
  const body = fixture('new-video.xml');
  const expected = [{ source: 'youtube', itemIds: ['dQw4w9WgXcQ'] }];

  it.each([false, true])(
    'queues the video of a signed push (base64: %s)',
    async base64 => {
      const response = await handler(post(body, sign(body), base64));
      expect(response.statusCode).toBe(202);
      expect(send).toHaveBeenCalledWith(QUEUE_URL, expected);
    }
  );

  it.each([undefined, 'sha1=00', sign(Buffer.from('another body'))])(
    'answers 202 and queues nothing for the signature %s',
    async signature => {
      const response = await handler(post(body, signature));
      expect(response.statusCode).toBe(202);
      expect(send).not.toHaveBeenCalled();
    }
  );

  it('queues nothing for a signed deletion', async () => {
    const deleted = fixture('deleted-video.xml');
    const response = await handler(post(deleted, sign(deleted)));
    expect(response.statusCode).toBe(202);
    expect(send).not.toHaveBeenCalled();
  });

  it('refuses a body over 64 KB', async () => {
    const big = Buffer.alloc(65 * 1024, 'a');
    const response = await handler(post(big, sign(big)));
    expect(response.statusCode).toBe(413);
    expect(send).not.toHaveBeenCalled();
  });

  it('answers 500 when the message cannot be queued, so the hub retries', async () => {
    send.mockRejectedValueOnce(new Error('SQS down'));
    const response = await handler(post(body, sign(body)));
    expect(response.statusCode).toBe(500);
  });
});

describe('GET /youtube/webhook', () => {
  const topic =
    'https://www.youtube.com/xml/feeds/videos.xml?channel_id=UCabcdefghijklmnopqrstuv';

  const channelId = 'UCabcdefghijklmnopqrstuv';
  const subscribe = {
    'hub.mode': 'subscribe',
    'hub.topic': topic,
    'hub.challenge': 'hello-123',
    'hub.lease_seconds': '432000'
  };

  it('answers the exact challenge as plain text and records the lease', async () => {
    const response = await handler(get(subscribe));
    expect(response).toMatchObject({
      statusCode: 200,
      body: 'hello-123',
      headers: { 'content-type': 'text/plain; charset=utf-8' }
    });
    const [table, channel, lease] =
      vi.mocked(confirmSubscribed).mock.calls[0] ?? [];
    expect([table, channel]).toEqual(['test-table', channelId]);
    expect(Date.parse(lease ?? '') - Date.now()).toBeGreaterThan(431000 * 1000);
  });

  it('confirms an unsubscribe it asked for', async () => {
    const response = await handler(
      get({ ...subscribe, 'hub.mode': 'unsubscribe' })
    );
    expect(response.statusCode).toBe(200);
    expect(confirmUnsubscribed).toHaveBeenCalledWith(
      'test-table',
      channelId,
      expect.any(Date)
    );
  });

  it('answers 404 to a request it did not make', async () => {
    vi.mocked(confirmSubscribed).mockResolvedValueOnce(false);
    const response = await handler(get(subscribe));
    expect(response.statusCode).toBe(404);
  });

  it('answers 500 when DynamoDB fails, so the hub retries', async () => {
    vi.mocked(confirmSubscribed).mockRejectedValueOnce(new Error('down'));
    const response = await handler(get(subscribe));
    expect(response.statusCode).toBe(500);
  });

  it('records a denial and answers 200 with no body', async () => {
    const response = await handler(
      get({ 'hub.mode': 'denied', 'hub.topic': topic, 'hub.reason': 'nope' })
    );
    expect(response).toEqual({ statusCode: 200 });
    expect(markHubDenied).toHaveBeenCalledWith(
      'test-table',
      channelId,
      'nope',
      expect.any(Date)
    );
  });

  it('answers 404 to anything else', async () => {
    const response = await handler(
      get({
        'hub.mode': 'subscribe',
        'hub.topic': 'https://example.com/feed',
        'hub.challenge': 'x'
      })
    );
    expect(response.statusCode).toBe(404);
  });
});
