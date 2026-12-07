import { afterEach, describe, expect, it, vi } from 'vitest';
import { GoogleApiError } from '../../../../src/youtube/infrastructure/google-http';
import {
  listMyPlaylists,
  listPlaylistEntries,
  listSubscribedAmong,
  listSubscriptions,
  listVideos,
  listVideosAsUser,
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

const subscription = (channelId: string) => ({
  snippet: { title: channelId, resourceId: { channelId } }
});

describe('listSubscriptions', () => {
  it('uses the default order and returns the total', async () => {
    answer(200, {
      items: [subscription('c1')],
      nextPageToken: 'p2',
      pageInfo: { totalResults: 72 }
    });
    const page = await listSubscriptions('token');
    expect(page).toEqual({
      items: [{ channelId: 'c1', title: 'c1' }],
      nextPageToken: 'p2',
      totalResults: 72
    });
    const url = new URL(vi.mocked(fetch).mock.calls[0]?.[0] as string);
    expect(url.searchParams.has('order')).toBe(false);
  });
});

describe('listSubscribedAmong', () => {
  it('asks for these channels only and returns the subscribed ones', async () => {
    answer(200, { items: [subscription('c2')] });
    expect(await listSubscribedAmong('token', ['c1', 'c2'])).toEqual(
      new Set(['c2'])
    );
    const url = new URL(vi.mocked(fetch).mock.calls[0]?.[0] as string);
    expect(url.searchParams.get('forChannelId')).toBe('c1,c2');
    expect(url.searchParams.get('mine')).toBe('true');
  });

  it('treats a missing items list as none subscribed', async () => {
    answer(200, {});
    expect(await listSubscribedAmong('token', ['c1'])).toEqual(new Set());
  });
});

describe('listVideosAsUser', () => {
  it('sends the token, not a key', async () => {
    answer(200, { items: [video] });
    expect(await listVideosAsUser('token', ['v1'])).toHaveLength(1);
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(new URL(url as string).searchParams.has('key')).toBe(false);
    expect((init?.headers as Record<string, string>)['authorization']).toBe(
      'Bearer token'
    );
  });
});

describe('listMyPlaylists', () => {
  it('maps playlists, privacy included', async () => {
    answer(200, {
      nextPageToken: 'p2',
      items: [
        {
          id: 'PL1',
          snippet: {
            title: 'Learn',
            thumbnails: { high: { url: 'https://i.ytimg.com/h.jpg' } }
          },
          status: { privacyStatus: 'unlisted' }
        },
        { id: 'PL2', snippet: { title: 'Sports' } }
      ]
    });
    expect(await listMyPlaylists('token')).toEqual({
      items: [
        {
          id: 'PL1',
          title: 'Learn',
          thumbnailUrl: 'https://i.ytimg.com/h.jpg',
          privacy: 'unlisted'
        },
        // No status: counted as private, never more visible than YouTube says.
        { id: 'PL2', title: 'Sports', privacy: 'private' }
      ],
      nextPageToken: 'p2'
    });
    const url = new URL(vi.mocked(fetch).mock.calls[0]?.[0] as string);
    expect(url.searchParams.get('mine')).toBe('true');
  });
});

describe('listPlaylistEntries', () => {
  const entry = (videoId: string, owner?: string) => ({
    snippet: owner ? { videoOwnerChannelId: owner } : {},
    contentDetails: { videoId }
  });

  it('keeps the shown videos and counts the hidden ones', async () => {
    answer(200, { items: [entry('v1', 'c1'), entry('v2'), entry('v3', 'c2')] });
    expect(await listPlaylistEntries('token', 'PL1')).toEqual({
      videoIds: ['v1', 'v3'],
      hidden: 1,
      nextPageToken: null
    });
  });

  it('returns null for a playlist that is gone', async () => {
    answer(404, { error: { errors: [{ reason: 'playlistNotFound' }] } });
    expect(await listPlaylistEntries('token', 'PL1')).toBeNull();
  });

  it('throws other errors', async () => {
    answer(403, { error: { errors: [{ reason: 'quotaExceeded' }] } });
    await expect(listPlaylistEntries('token', 'PL1')).rejects.toBeInstanceOf(
      GoogleApiError
    );
  });
});
