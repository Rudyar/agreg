import { createHmac } from 'node:crypto';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sendJsonBatch } from '../../../../src/common/infrastructure/sqs';
import { handler } from '../../../../src/youtube/entrypoints/webhooks-handler';
import { fixture } from '../webhook/fixtures';

vi.mock('../../../../src/common/infrastructure/ssm', () => ({
  getSecureParameter: vi.fn(() => Promise.resolve(SECRET))
}));
vi.mock('../../../../src/common/infrastructure/sqs', () => ({
  sendJsonBatch: vi.fn(() => Promise.resolve())
}));

const SECRET = 'test-webhook-secret';
const QUEUE_URL = 'https://sqs.example/video-details';
const send = vi.mocked(sendJsonBatch);

process.env['WEBHOOK_SECRET_PARAM_NAME'] = '/agreg/test/youtube/webhook-secret';
process.env['VIDEO_DETAILS_QUEUE_URL'] = QUEUE_URL;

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

  it('answers the exact challenge as plain text', async () => {
    const response = await handler(
      get({
        'hub.mode': 'subscribe',
        'hub.topic': topic,
        'hub.challenge': 'hello-123',
        'hub.lease_seconds': '432000'
      })
    );
    expect(response).toMatchObject({
      statusCode: 200,
      body: 'hello-123',
      headers: { 'content-type': 'text/plain; charset=utf-8' }
    });
  });

  it('answers 200 with no body to a denial', async () => {
    const response = await handler(
      get({ 'hub.mode': 'denied', 'hub.topic': topic })
    );
    expect(response).toEqual({ statusCode: 200 });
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
