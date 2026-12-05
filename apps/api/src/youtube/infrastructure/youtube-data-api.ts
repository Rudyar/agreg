// YouTube Data API v3. As the user (OAuth access token): their channel and
// subscriptions. Public data (API key): channels, playlists, videos.
import { z } from 'zod';
import type { Creator } from '../domain/creator';
import type { Video } from '../domain/video';
import { GoogleApiError, getPublicYouTube, getYouTube } from './google-http';

const ChannelsResponse = z.object({
  items: z
    .array(
      z.object({ id: z.string(), snippet: z.object({ title: z.string() }) })
    )
    .optional()
});

/** The channel of the signed-in Google account, or null if it has none. */
export async function getMyChannel(
  accessToken: string
): Promise<{ id: string; title: string } | null> {
  const result = await getYouTube(accessToken, '/channels', ChannelsResponse, {
    part: 'snippet',
    mine: 'true'
  });
  const channel = result.items?.[0];
  return channel ? { id: channel.id, title: channel.snippet.title } : null;
}

const Thumbnail = z.object({ url: z.string() });

const SubscriptionsResponse = z.object({
  nextPageToken: z.string().optional(),
  pageInfo: z.object({ totalResults: z.number().optional() }).optional(),
  items: z
    .array(
      z.object({
        snippet: z.object({
          title: z.string(),
          resourceId: z.object({ channelId: z.string() }),
          thumbnails: z.object({ default: Thumbnail.optional() }).optional()
        })
      })
    )
    .optional()
});

/**
 * One page of 50 subscriptions (1 unit), in YouTube's default order. The
 * paging is not reliable: a channel can be missing from every page, or on
 * two. totalResults is YouTube's own count, to measure the gap.
 */
export async function listSubscriptions(
  accessToken: string,
  pageToken?: string
): Promise<{
  items: Creator[];
  nextPageToken: string | null;
  totalResults: number | null;
}> {
  const result = await getYouTube(
    accessToken,
    '/subscriptions',
    SubscriptionsResponse,
    {
      part: 'snippet',
      mine: 'true',
      maxResults: '50',
      ...(pageToken ? { pageToken } : {})
    }
  );
  return {
    items: (result.items ?? []).map(({ snippet }) => {
      const thumbnailUrl = snippet.thumbnails?.default?.url;
      return {
        channelId: snippet.resourceId.channelId,
        title: snippet.title,
        ...(thumbnailUrl ? { thumbnailUrl } : {})
      };
    }),
    nextPageToken: result.nextPageToken ?? null,
    totalResults: result.pageInfo?.totalResults ?? null
  };
}

const UploadsResponse = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        contentDetails: z
          .object({
            relatedPlaylists: z
              .object({ uploads: z.string().optional() })
              .optional()
          })
          .optional()
      })
    )
    .optional()
});

/**
 * The "uploads" playlist of up to 50 channels, in one call (1 unit).
 * Channels that no longer exist are absent from the map.
 */
export async function listUploadsPlaylists(
  apiKey: string,
  channelIds: string[]
): Promise<Map<string, string>> {
  const result = await getPublicYouTube(apiKey, '/channels', UploadsResponse, {
    part: 'contentDetails',
    id: channelIds.join(','),
    maxResults: '50'
  });
  const playlists = new Map<string, string>();
  for (const channel of result.items ?? []) {
    const uploads = channel.contentDetails?.relatedPlaylists?.uploads;
    if (uploads) playlists.set(channel.id, uploads);
  }
  return playlists;
}

/**
 * Which of these channels (50 at most) the user is subscribed to, in one
 * call (1 unit). Exact, unlike the paging of listSubscriptions: used to
 * confirm a channel is really gone before removing it.
 */
export async function listSubscribedAmong(
  accessToken: string,
  channelIds: string[]
): Promise<Set<string>> {
  const result = await getYouTube(
    accessToken,
    '/subscriptions',
    SubscriptionsResponse,
    {
      part: 'snippet',
      mine: 'true',
      forChannelId: channelIds.join(','),
      maxResults: '50'
    }
  );
  return new Set(
    (result.items ?? []).map(({ snippet }) => snippet.resourceId.channelId)
  );
}

const PlaylistItemsResponse = z.object({
  items: z
    .array(z.object({ contentDetails: z.object({ videoId: z.string() }) }))
    .optional()
});

/** Ids of the latest videos of an uploads playlist (1 unit). */
export async function listRecentUploads(
  apiKey: string,
  playlistId: string,
  max: number
): Promise<string[]> {
  try {
    const result = await getPublicYouTube(
      apiKey,
      '/playlistItems',
      PlaylistItemsResponse,
      {
        part: 'contentDetails',
        playlistId,
        maxResults: String(max)
      }
    );
    return (result.items ?? []).map(item => item.contentDetails.videoId);
  } catch (error) {
    // A channel that never uploaded has no playlist yet: nothing to read.
    if (error instanceof GoogleApiError && error.status === 404) return [];
    throw error;
  }
}

const VideosResponse = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        snippet: z.object({
          title: z.string(),
          channelId: z.string(),
          channelTitle: z.string(),
          publishedAt: z.string(),
          liveBroadcastContent: z.string().optional(),
          // default, medium, high, standard, maxres: any of them may be absent.
          thumbnails: z.record(z.string(), Thumbnail).optional()
        }),
        contentDetails: z.object({ duration: z.string().optional() })
      })
    )
    .optional()
});

/**
 * Details of up to 50 videos, in one call (1 unit). Deleted and private
 * videos are simply absent from the answer.
 */
export async function listVideos(
  apiKey: string,
  videoIds: string[]
): Promise<Video[]> {
  const result = await getPublicYouTube(apiKey, '/videos', VideosResponse, {
    part: 'snippet,contentDetails',
    id: videoIds.join(','),
    maxResults: '50'
  });
  return (result.items ?? []).map(({ id, snippet, contentDetails }) => {
    const thumbnails = snippet.thumbnails ?? {};
    const thumbnailUrl =
      thumbnails['medium']?.url ??
      thumbnails['high']?.url ??
      thumbnails['default']?.url;
    return {
      id,
      title: snippet.title,
      channelId: snippet.channelId,
      channelTitle: snippet.channelTitle,
      publishedAt: snippet.publishedAt,
      ...(thumbnailUrl ? { thumbnailUrl } : {}),
      durationSeconds: parseDuration(contentDetails.duration ?? ''),
      liveBroadcastContent: snippet.liveBroadcastContent ?? 'none'
    };
  });
}

/** ISO 8601 duration to seconds: 'PT1H2M3S' is 3723. 0 when unreadable. */
export function parseDuration(value: string): number {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(
    value
  );
  if (!match) return 0;
  // A missing part (no hours, say) is undefined: Number gives NaN, so 0.
  const [days = 0, hours = 0, minutes = 0, seconds = 0] = match
    .slice(1)
    .map(part => Number(part) || 0);
  return days * 86_400 + hours * 3600 + minutes * 60 + seconds;
}
