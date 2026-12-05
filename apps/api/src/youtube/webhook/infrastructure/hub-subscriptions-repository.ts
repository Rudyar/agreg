// The hub* attributes of CREATOR#youtube#<channelId> / META: the channel's
// WebSub subscription. hub-jobs records what it asks the hub, the webhook
// records what the hub confirms. Each write is conditional on the state it
// expects, so a late or unexpected verification is refused, not recorded.
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { db } from '../../../common/infrastructure/dynamo';
import { creatorKey } from '../../../common/infrastructure/table-keys';
import type { HubSubscription } from '../../domain/hub-subscription';
import { hubSubscriptionOf } from '../../infrastructure/creators-repository';

/** The channel's subscription, or undefined if never asked. */
export async function getHubSubscription(
  tableName: string,
  channelId: string
): Promise<HubSubscription | undefined> {
  const result = await db.send(
    new GetCommand({
      TableName: tableName,
      Key: creatorKey(channelId),
      ProjectionExpression: 'hubStatus, hubRequestedAt, hubLeaseExpiresAt'
    })
  );
  return result.Item ? hubSubscriptionOf(result.Item) : undefined;
}

/**
 * Written before calling the hub: its verification GET can arrive before
 * its answer to us. False when the creator row does not exist (nothing to
 * subscribe to): no half row is created.
 */
export async function markHubRequested(
  tableName: string,
  channelId: string,
  action: 'subscribe' | 'unsubscribe',
  now: Date
): Promise<boolean> {
  return conditionalUpdate({
    TableName: tableName,
    Key: creatorKey(channelId),
    UpdateExpression: 'SET hubStatus = :status, hubRequestedAt = :now',
    ConditionExpression: 'attribute_exists(PK)',
    ExpressionAttributeValues: {
      ':status': action === 'subscribe' ? 'subscribing' : 'unsubscribing',
      ':now': now.toISOString()
    }
  });
}

/**
 * The hub confirms a subscribe. Only if we asked (subscribing) or are
 * renewing (subscribed). False otherwise: the webhook answers 404.
 */
export async function confirmSubscribed(
  tableName: string,
  channelId: string,
  leaseExpiresAt: string | undefined,
  now: Date
): Promise<boolean> {
  return conditionalUpdate({
    TableName: tableName,
    Key: creatorKey(channelId),
    UpdateExpression: leaseExpiresAt
      ? 'SET hubStatus = :subscribed, hubVerifiedAt = :now, hubLeaseExpiresAt = :lease REMOVE hubDeniedReason'
      : 'SET hubStatus = :subscribed, hubVerifiedAt = :now REMOVE hubLeaseExpiresAt, hubDeniedReason',
    ConditionExpression: 'hubStatus IN (:subscribing, :subscribed)',
    ExpressionAttributeValues: {
      ':subscribing': 'subscribing',
      ':subscribed': 'subscribed',
      ':now': now.toISOString(),
      ...(leaseExpiresAt ? { ':lease': leaseExpiresAt } : {})
    }
  });
}

/**
 * The hub confirms an unsubscribe. Only if we asked for it: after a
 * re-follow the status is subscribing again, so a late unsubscribe is
 * refused and the subscription stays.
 */
export async function confirmUnsubscribed(
  tableName: string,
  channelId: string,
  now: Date
): Promise<boolean> {
  return conditionalUpdate({
    TableName: tableName,
    Key: creatorKey(channelId),
    UpdateExpression:
      'SET hubStatus = :unsubscribed, hubVerifiedAt = :now REMOVE hubLeaseExpiresAt',
    ConditionExpression: 'hubStatus = :unsubscribing',
    ExpressionAttributeValues: {
      ':unsubscribing': 'unsubscribing',
      ':unsubscribed': 'unsubscribed',
      ':now': now.toISOString()
    }
  });
}

/** The hub refused or dropped the subscription. Only on a channel we asked. */
export async function markHubDenied(
  tableName: string,
  channelId: string,
  reason: string | undefined,
  now: Date
): Promise<boolean> {
  return conditionalUpdate({
    TableName: tableName,
    Key: creatorKey(channelId),
    UpdateExpression: reason
      ? 'SET hubStatus = :denied, hubVerifiedAt = :now, hubDeniedReason = :reason REMOVE hubLeaseExpiresAt'
      : 'SET hubStatus = :denied, hubVerifiedAt = :now REMOVE hubLeaseExpiresAt, hubDeniedReason',
    ConditionExpression: 'attribute_exists(hubStatus)',
    ExpressionAttributeValues: {
      ':denied': 'denied',
      ':now': now.toISOString(),
      // The hub's text, cut: it is only kept for debugging.
      ...(reason ? { ':reason': reason.slice(0, 200) } : {})
    }
  });
}

/** True when written, false when the condition did not hold. */
async function conditionalUpdate(
  input: ConstructorParameters<typeof UpdateCommand>[0]
): Promise<boolean> {
  try {
    await db.send(new UpdateCommand(input));
    return true;
  } catch (error) {
    if (error instanceof ConditionalCheckFailedException) return false;
    throw error;
  }
}
