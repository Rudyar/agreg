// The messages on the sync queues. They are the only coupling between the
// sender and the worker, so they are parsed strictly: a bad message is a bug,
// it fails, and after 3 tries it lands in the dead-letter queue.

/** user-sync queue: bring this user's follows up to date. */
export type UserSyncMessage = { userId: string };

export function parseUserSyncMessage(body: string): UserSyncMessage {
  const parsed: unknown = JSON.parse(body);
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    !('userId' in parsed) ||
    typeof parsed.userId !== 'string' ||
    parsed.userId === ''
  ) {
    throw new Error('Invalid user-sync message');
  }
  return { userId: parsed.userId };
}
