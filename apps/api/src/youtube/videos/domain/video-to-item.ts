import type { Item } from '../../../feed/domain/item';
import type { Video } from '../../domain/video';

/** A video as an Item. The date goes through toISOString to sort as text. */
export function toItem(video: Video): Omit<Item, 'fanOutDoneAt'> {
  return {
    itemId: `youtube#${video.id}`,
    source: 'youtube',
    creatorId: `youtube#${video.channelId}`,
    creatorTitle: video.channelTitle,
    title: video.title,
    ...(video.thumbnailUrl ? { thumbnailUrl: video.thumbnailUrl } : {}),
    publishedAt: new Date(video.publishedAt).toISOString(),
    durationSeconds: video.durationSeconds
  };
}
