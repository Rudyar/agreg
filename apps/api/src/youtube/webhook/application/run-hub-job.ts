// hub-jobs: make the hub match the truth for one channel. The message only
// says "look at this channel"; what to do is read from DynamoDB, so a
// duplicate, a late retry or events in any order all end the same way.
import { getSecureParameter } from '../../../common/infrastructure/ssm';
import type { HubJobsConfig } from '../../config';
import type { FollowersChange } from '../../domain/events';
import { planHubAction } from '../../domain/hub-subscription';
import { hasFollowers } from '../../infrastructure/follows-repository';
import { channelFeedUrl } from '../domain/verification';
import {
  getHubSubscription,
  markHubRequested
} from '../infrastructure/hub-subscriptions-repository';
import { requestHub } from '../infrastructure/websub-hub';

/** Throws when DynamoDB or the hub fails: SQS retries, then the DLQ. */
export async function runHubJob(
  config: HubJobsConfig,
  channelId: string,
  change: FollowersChange
): Promise<void> {
  const table = config.tableName;
  const [followed, hub] = await Promise.all([
    hasFollowers(table, channelId),
    getHubSubscription(table, channelId)
  ]);
  const now = new Date();
  const action = planHubAction(followed, hub, now);
  if (action === 'none') {
    console.log('hub job: nothing to do', {
      channelId,
      change,
      followed,
      status: hub?.status
    });
    return;
  }

  // Before the call: the hub may verify before it even answers us, and the
  // webhook only confirms what is recorded here.
  if (!(await markHubRequested(table, channelId, action, now))) {
    console.warn('hub job skipped: no creator row', { channelId, change });
    return;
  }

  const [callback, secret] = await Promise.all([
    getSecureParameter(config.webhookUrlParam),
    getSecureParameter(config.secretParam)
  ]);
  await requestHub(action, {
    topic: channelFeedUrl(channelId),
    callback,
    secret
  });
  console.log(`hub ${action} requested`, {
    channelId,
    change,
    previousStatus: hub?.status
  });
}
