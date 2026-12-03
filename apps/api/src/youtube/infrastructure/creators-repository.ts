// Creators: CREATOR#youtube#<channelId> / META. Shared by every follower.
import { UpdateCommand } from '@aws-sdk/lib-dynamodb';
import {
  batchGet,
  db,
  optionalString
} from '../../common/infrastructure/dynamo';
import { creatorKey } from '../../common/infrastructure/table-keys';
import type { Creator, StoredCreator } from '../domain/creator';

/**
 * Writes the channel's name and picture. Leaves the step 9 fields
 * (uploadsPlaylistId, lastCheckedAt) alone.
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
    const uploadsPlaylistId = optionalString(row, 'uploadsPlaylistId');
    const lastCheckedAt = optionalString(row, 'lastCheckedAt');
    return {
      channelId: row['channelId'] as string,
      title: row['title'] as string,
      ...(thumbnailUrl ? { thumbnailUrl } : {}),
      ...(uploadsPlaylistId ? { uploadsPlaylistId } : {}),
      ...(lastCheckedAt ? { lastCheckedAt } : {})
    };
  });
}

/** Stored once per channel: it never changes. */
export async function setUploadsPlaylist(
  tableName: string,
  channelId: string,
  uploadsPlaylistId: string
): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: tableName,
      Key: creatorKey(channelId),
      UpdateExpression: 'SET uploadsPlaylistId = :playlist',
      ExpressionAttributeValues: { ':playlist': uploadsPlaylistId }
    })
  );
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
