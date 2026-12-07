// YouTube Data API v3. As the user (OAuth access token): their channel,
// subscriptions and own playlists. Public data (API key): uploads, videos.
import type { CollectionPrivacy } from '@agreg/shared';
import { z } from 'zod';
import type { Creator } from '../domain/creator';
import type { Playlist, PlaylistEntriesPage } from '../domain/playlist';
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

/** Ids of the latest videos of a playlist (1 unit). */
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
    // No playlist (a channel that never uploaded, or only Shorts for the
    // long-form one): nothing to read.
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
  const result = await getPublicYouTube(
    apiKey,
    '/videos',
    VideosResponse,
    videosQuery(videoIds)
  );
  return toVideos(result);
}

/**
 * The same, as the user: their own private videos are found too (1 unit).
 * Other people's private videos are still absent.
 */
export async function listVideosAsUser(
  accessToken: string,
  videoIds: string[]
): Promise<Video[]> {
  const result = await getYouTube(
    accessToken,
    '/videos',
    VideosResponse,
    videosQuery(videoIds)
  );
  return toVideos(result);
}

function videosQuery(videoIds: string[]) {
  return {
    part: 'snippet,contentDetails',
    id: videoIds.join(','),
    maxResults: '50'
  };
}

function toVideos(result: z.infer<typeof VideosResponse>): Video[] {
  return (result.items ?? []).map(({ id, snippet, contentDetails }) => {
    const thumbnailUrl = pickThumbnail(snippet.thumbnails);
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

/** Medium first: the size of a card. Any of them may be absent. */
function pickThumbnail(
  thumbnails: Record<string, { url: string }> | undefined
): string | undefined {
  const all = thumbnails ?? {};
  return all['medium']?.url ?? all['high']?.url ?? all['default']?.url;
}

const PlaylistsResponse = z.object({
  nextPageToken: z.string().optional(),
  items: z
    .array(
      z.object({
        id: z.string(),
        snippet: z.object({
          title: z.string(),
          thumbnails: z.record(z.string(), Thumbnail).optional()
        }),
        status: z.object({ privacyStatus: z.string() }).optional()
      })
    )
    .optional()
});

/**
 * One page of 50 playlists of the user's own channel (1 unit): public,
 * unlisted and private. Not Watch Later or History (YouTube hides them from
 * apps), not the playlists of other channels the user saved.
 */
export async function listMyPlaylists(
  accessToken: string,
  pageToken?: string
): Promise<{ items: Playlist[]; nextPageToken: string | null }> {
  const result = await getYouTube(
    accessToken,
    '/playlists',
    PlaylistsResponse,
    {
      part: 'snippet,status',
      mine: 'true',
      maxResults: '50',
      ...(pageToken ? { pageToken } : {})
    }
  );
  return {
    items: (result.items ?? []).map(({ id, snippet, status }) => {
      const thumbnailUrl = pickThumbnail(snippet.thumbnails);
      return {
        id,
        title: snippet.title,
        ...(thumbnailUrl ? { thumbnailUrl } : {}),
        privacy: toPrivacy(status?.privacyStatus)
      };
    }),
    nextPageToken: result.nextPageToken ?? null
  };
}

/** Anything unknown counts as private: never show more than YouTube does. */
function toPrivacy(value: string | undefined): CollectionPrivacy {
  return value === 'public' || value === 'unlisted' ? value : 'private';
}

const PlaylistEntriesResponse = z.object({
  nextPageToken: z.string().optional(),
  items: z
    .array(
      z.object({
        snippet: z.object({
          // Absent on private and deleted videos of other channels.
          videoOwnerChannelId: z.string().optional()
        }),
        contentDetails: z.object({ videoId: z.string() })
      })
    )
    .optional()
});

/**
 * One page of 50 entries of a playlist, as the user (1 unit): the user's
 * private playlists are readable too. Null when the playlist is gone
 * (deleted on YouTube between two calls).
 */
export async function listPlaylistEntries(
  accessToken: string,
  playlistId: string,
  pageToken?: string
): Promise<PlaylistEntriesPage | null> {
  let result: z.infer<typeof PlaylistEntriesResponse>;
  try {
    result = await getYouTube(
      accessToken,
      '/playlistItems',
      PlaylistEntriesResponse,
      {
        part: 'snippet,contentDetails',
        playlistId,
        maxResults: '50',
        ...(pageToken ? { pageToken } : {})
      }
    );
  } catch (error) {
    if (error instanceof GoogleApiError && error.status === 404) return null;
    throw error;
  }
  const items = result.items ?? [];
  const shown = items.filter(item => item.snippet.videoOwnerChannelId);
  return {
    videoIds: shown.map(item => item.contentDetails.videoId),
    hidden: items.length - shown.length,
    nextPageToken: result.nextPageToken ?? null
  };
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
