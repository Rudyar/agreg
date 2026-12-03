import { afterEach, describe, expect, it, vi } from 'vitest';
import { GoogleApiError } from '../../../../src/youtube/infrastructure/google-http';
import {
  listVideos,
  parseDuration
} from '../../../../src/youtube/infrastructure/youtube-data-api';

/** The next fetch answers this JSON with this status. */
function answer(status: number, body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })))
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const video = {
  id: 'v1',
  snippet: {
    title: 'Title',
    channelId: 'c1',
    channelTitle: 'Channel',
    publishedAt: '2026-12-01T10:00:00Z',
    thumbnails: { medium: { url: 'https://i.ytimg.com/m.jpg' } }
  },
  contentDetails: { duration: 'PT4M13S' }
};

describe('parseDuration', () => {
  it.each([
    ['PT1H2M3S', 3723],
    ['PT4M13S', 253],
    ['PT45S', 45],
    ['PT2H', 7200],
    ['P1DT1S', 86_401],
    ['P0D', 0]
  ])('%s is %i seconds', (value, seconds) => {
    expect(parseDuration(value)).toBe(seconds);
  });

  it('returns 0 for something unreadable', () => {
    expect(parseDuration('')).toBe(0);
    expect(parseDuration('1:02:03')).toBe(0);
  });
});

describe('listVideos', () => {
  it('maps a video', async () => {
    answer(200, { items: [video] });
    expect(await listVideos('key', ['v1'])).toEqual([
      {
        id: 'v1',
        title: 'Title',
        channelId: 'c1',
        channelTitle: 'Channel',
        publishedAt: '2026-12-01T10:00:00Z',
        thumbnailUrl: 'https://i.ytimg.com/m.jpg',
        durationSeconds: 253,
        liveBroadcastContent: 'none'
      }
    ]);
  });

  it('maps a video without thumbnails or duration', async () => {
    const snippet = { ...video.snippet, thumbnails: undefined };
    answer(200, { items: [{ ...video, snippet, contentDetails: {} }] });
    const [mapped] = await listVideos('key', ['v1']);
    expect(mapped).not.toHaveProperty('thumbnailUrl');
    expect(mapped?.durationSeconds).toBe(0);
  });

  it('treats a missing items list as no videos', async () => {
    answer(200, {});
    expect(await listVideos('key', ['v1'])).toEqual([]);
  });

  it('fails with bad_response when a field we read is missing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    answer(200, { items: [{ id: 'v1', contentDetails: {} }] });
    await expect(listVideos('key', ['v1'])).rejects.toMatchObject({
      status: 200,
      code: 'bad_response'
    });
  });

  it("reads YouTube's error reason", async () => {
    answer(403, { error: { errors: [{ reason: 'quotaExceeded' }] } });
    const error = await listVideos('key', ['v1']).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GoogleApiError);
    expect(error).toMatchObject({ status: 403, code: 'quotaExceeded' });
  });
});
