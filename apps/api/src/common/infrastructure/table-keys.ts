// Every key of the single DynamoDB table, in one place. This file is also
// the map of the table: what lives under which PK and SK.
//
//   PK                          SK                               row
//   USER#<userId>               YOUTUBE#CONNECTION               YouTube connection
//   USER#<userId>               OAUTHSTATE#<state>               consent in progress (TTL)
//   USER#<userId>               SYNC#youtube                     sync run (lock + status)
//   USER#<userId>               FOLLOW#youtube#<channelId>       follow (+ GSI1)
//   USER#<userId>               FEED#<publishedAt>#<itemId>      feed row
//   CREATOR#youtube#<channelId> META                             creator (+ hub*: WebSub subscription)
//   ITEM#<itemId>               META                             item (a video)
//   USER#<userId>               COLLECTION#<collectionId>        collection (a playlist)
//   USER#<userId>               LIBRARY#youtube                  library refresh (status)
//   USER#<userId>               PROGRESS#<itemId>                watch progress (position, watched)
//
// GSI1 (KEYS_ONLY, sparse): GSI1PK = CREATOR#youtube#<channelId>,
// GSI1SK = USER#<userId>, only on follow rows: the followers of a channel.
//
// GSI2 (KEYS_ONLY, sparse): GSI2PK = CONNECTED#youtube, GSI2SK = connectedAt,
// only on connection rows while connected: the users the daily job syncs.

export const userPk = (userId: string) => `USER#${userId}`;
export const userIdOf = (pk: string) => pk.slice('USER#'.length);

export const CONNECTION_SK = 'YOUTUBE#CONNECTION';
export const oauthStateSk = (state: string) => `OAUTHSTATE#${state}`;
export const SYNC_SK = 'SYNC#youtube';

export const FOLLOW_PREFIX = 'FOLLOW#youtube#';
export const followSk = (channelId: string) => `${FOLLOW_PREFIX}${channelId}`;

export const FEED_PREFIX = 'FEED#';
/** Newest first, because the date leads the sort key. */
export const feedSk = (publishedAt: string, itemId: string) =>
  `${FEED_PREFIX}${publishedAt}#${itemId}`;

export const creatorPk = (channelId: string) => `CREATOR#youtube#${channelId}`;
export const creatorKey = (channelId: string) => ({
  PK: creatorPk(channelId),
  SK: 'META'
});

export const itemKey = (itemId: string) => ({
  PK: `ITEM#${itemId}`,
  SK: 'META'
});

/** collectionId is '<source>#<id>', like itemId. */
export const COLLECTION_PREFIX = 'COLLECTION#';
export const collectionSk = (collectionId: string) =>
  `${COLLECTION_PREFIX}${collectionId}`;
export const LIBRARY_SYNC_SK = 'LIBRARY#youtube';

/** Written by the player only, never by a sync. */
export const progressKey = (userId: string, itemId: string) => ({
  PK: userPk(userId),
  SK: `PROGRESS#${itemId}`
});

export const GSI1 = 'GSI1';

export const GSI2 = 'GSI2';
/** GSI2PK of every connected YouTube connection row. */
export const CONNECTED_LIST = 'CONNECTED#youtube';
