import type { YouTubeSubscriptionsResponse } from '@agreg/shared';
import type { YouTubeConfig } from '../../config';
import { getCreators } from '../../infrastructure/creators-repository';
import { listFollows } from '../../infrastructure/follows-repository';

/**
 * The channels the user follows, as of the last sync. Read from DynamoDB:
 * no YouTube call, no quota.
 */
export async function listMySubscriptions(
  config: YouTubeConfig,
  userId: string
): Promise<YouTubeSubscriptionsResponse> {
  const follows = await listFollows(config.tableName, userId);
  const creators = await getCreators(
    config.tableName,
    follows.map(follow => follow.channelId)
  );
  creators.sort((a, b) => a.title.localeCompare(b.title));
  return {
    items: creators.map(({ channelId, title, thumbnailUrl }) => ({
      channelId,
      title,
      ...(thumbnailUrl ? { thumbnailUrl } : {})
    }))
  };
}
