// PUT /progress/{source}/{externalId}: the player reports where it is, or
// the user toggles watched.
import type { ItemProgress, SaveProgressRequest } from '@agreg/shared';
import { getItems } from '../../feed/infrastructure/items-repository';
import { ItemNotFoundError } from '../domain/errors';
import {
  positionUpdate,
  toItemProgress,
  watchedUpdate
} from '../domain/progress';
import {
  savePosition,
  saveWatched
} from '../infrastructure/progress-repository';

export async function saveProgress(
  tableName: string,
  userId: string,
  itemId: string,
  request: SaveProgressRequest
): Promise<ItemProgress> {
  if ('watched' in request) {
    return toItemProgress(
      await saveWatched(
        tableName,
        userId,
        itemId,
        watchedUpdate(request.watched)
      )
    );
  }

  // The Item gives the duration, and proves the id is real: no rows for
  // videos Agreg never stored.
  const item = (await getItems(tableName, [itemId])).get(itemId);
  if (!item) throw new ItemNotFoundError();

  return toItemProgress(
    await savePosition(
      tableName,
      userId,
      itemId,
      positionUpdate(request.positionSeconds, item.durationSeconds)
    )
  );
}
