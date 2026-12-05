// Creators: CREATOR#youtube#<channelId> / META. Shared by every follower.
import { UpdateCommand } from '@aws-sdk/lib-dynamodb';
import {
  batchGet,
  db,
  optionalString
} from '../../common/infrastructure/dynamo';
import { creatorKey } from '../../common/infrastructure/table-keys';
import type { Row } from '../../common/infrastructure/dynamo';
import type { Creator, StoredCreator } from '../domain/creator';
import type { HubStatus, HubSubscription } from '../domain/hub-subscription';

/**
 * Writes the channel's name and picture. Leaves lastCheckedAt and the hub*
 * fields alone.
 */
export async function upsertCreator(
  tableName: string,
  creator: Creator
): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: tableName,
      Key: creatorKey(creator.channelId),
      UpdateExpression: creator.thumbnailUrl
        ? 'SET title = :title, channelId = :channelId, thumbnailUrl = :thumbnailUrl'
        : 'SET title = :title, channelId = :channelId REMOVE thumbnailUrl',
      ExpressionAttributeValues: {
        ':title': creator.title,
        ':channelId': creator.channelId,
        ...(creator.thumbnailUrl
          ? { ':thumbnailUrl': creator.thumbnailUrl }
          : {})
      }
    })
  );
}

/** The creators' META rows. Missing rows are skipped. */
export async function getCreators(
  tableName: string,
  channelIds: string[]
): Promise<StoredCreator[]> {
  const rows = await batchGet(
    tableName,
    channelIds.map(channelId => creatorKey(channelId))
  );
  return rows.map(row => {
    const thumbnailUrl = optionalString(row, 'thumbnailUrl');
    const lastCheckedAt = optionalString(row, 'lastCheckedAt');
    const hub = hubSubscriptionOf(row);
    return {
      channelId: row['channelId'] as string,
      title: row['title'] as string,
      ...(thumbnailUrl ? { thumbnailUrl } : {}),
      ...(lastCheckedAt ? { lastCheckedAt } : {}),
      ...(hub ? { hub } : {})
    };
  });
}

export async function markCreatorChecked(
  tableName: string,
  channelId: string,
  checkedAt: string
): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: tableName,
      Key: creatorKey(channelId),
      UpdateExpression: 'SET lastCheckedAt = :at',
      ExpressionAttributeValues: { ':at': checkedAt }
    })
  );
}

const HUB_STATUSES: ReadonlySet<string> = new Set<HubStatus>([
  'subscribing',
  'subscribed',
  'unsubscribing',
  'unsubscribed',
  'denied'
]);

/** The hub* attributes of a creator row, or undefined if never asked. */
export function hubSubscriptionOf(row: Row): HubSubscription | undefined {
  const status = optionalString(row, 'hubStatus');
  if (!status || !HUB_STATUSES.has(status)) return undefined;
  const requestedAt = optionalString(row, 'hubRequestedAt');
  const leaseExpiresAt = optionalString(row, 'hubLeaseExpiresAt');
  return {
    status: status as HubStatus,
    ...(requestedAt ? { requestedAt } : {}),
    ...(leaseExpiresAt ? { leaseExpiresAt } : {})
  };
}
