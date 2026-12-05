import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  HubRequestError,
  requestHub
} from '../../../../../src/youtube/webhook/infrastructure/websub-hub';

const request = {
  topic:
    'https://www.youtube.com/xml/feeds/videos.xml?channel_id=UCabcdefghijklmnopqrstuv',
  callback: 'https://api.example/youtube/webhook',
  secret: 's3cret'
};

function answer(status: number, body = '') {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(new Response(status === 204 ? null : body, { status }))
    )
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('requestHub', () => {
  it.each([202, 204])('accepts %s', async status => {
    answer(status);
    await expect(requestHub('subscribe', request)).resolves.toBeUndefined();
  });

  it('sends the form the hub expects', async () => {
    answer(202);
    await requestHub('unsubscribe', request);
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(url).toBe('https://pubsubhubbub.appspot.com/subscribe');
    expect(init?.method).toBe('POST');
    expect(Object.fromEntries(init?.body as URLSearchParams)).toEqual({
      'hub.mode': 'unsubscribe',
      'hub.topic': request.topic,
      'hub.callback': request.callback,
      'hub.verify': 'async',
      'hub.secret': 's3cret'
    });
  });

  it.each([400, 429, 500])('throws on %s with the hub reason', async status => {
    answer(status, 'Invalid value for hub.callback');
    const failing = requestHub('subscribe', request);
    await expect(failing).rejects.toBeInstanceOf(HubRequestError);
    await expect(failing).rejects.toMatchObject({ status });
    await expect(failing).rejects.toThrow('Invalid value for hub.callback');
  });
});
