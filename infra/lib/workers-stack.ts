import * as cdk from 'aws-cdk-lib';
import * as events from 'aws-cdk-lib/aws-events';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type * as sqs from 'aws-cdk-lib/aws-sqs';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subs from 'aws-cdk-lib/aws-sns-subscriptions';
import type { Construct } from 'constructs';
import { getGoogleSecrets, getYoutubeApiKey } from './shared/google';
import { createVideoDetailsWorker } from './workers/video-details';
import { createUserSyncWorker } from './workers/user-sync';
import { createHubJobsWorker } from './workers/hub-jobs';
import { createEventRules } from './workers/event-rules';
import { DailySchedule } from './workers/daily-schedule';
import { createPlaylistsSyncWorker } from './workers/playlists-sync';

export type WorkersStackProps = {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  googleClientId: string;
  alertEmail: string;
} & cdk.StackProps;

export class WorkersStack extends cdk.Stack {
  public readonly userSync: sqs.IQueue;
  public readonly videoDetails: sqs.IQueue;
  public readonly playlistsSync: sqs.IQueue;

  constructor(scope: Construct, id: string, props: WorkersStackProps) {
    super(scope, id, props);

    const { stage, table, googleClientId, alertEmail } = props;

    const alertsTopic = new sns.Topic(this, 'Alerts', {
      topicName: `alerts-${stage}-agreg`
    });
    alertsTopic.addSubscription(new subs.EmailSubscription(alertEmail));

    const eventBus = new events.EventBus(this, 'EventBus', {
      eventBusName: `agreg-${stage}`
    });

    const youtubeApiKey = getYoutubeApiKey(this, stage);
    const { googleClientSecret, googleTokenKey } = getGoogleSecrets(
      this,
      stage
    );

    const videoDetails = createVideoDetailsWorker(this, {
      stage,
      table,
      alertsTopic,
      youtubeApiKey
    });

    const userSync = createUserSyncWorker(this, {
      stage,
      table,
      alertsTopic,
      eventBus,
      googleClientId,
      youtubeApiKey,
      videoDetailsQueue: videoDetails.queue,
      googleClientSecret,
      googleTokenKey
    });

    const playlistsSync = createPlaylistsSyncWorker(this, {
      stage,
      table,
      alertsTopic,
      googleClientId,
      googleClientSecret,
      googleTokenKey
    });

    const hubJobs = createHubJobsWorker(this, { stage, table, alertsTopic });

    createEventRules(this, {
      stage,
      eventBus,
      hubJobsQueue: hubJobs.queue,
      userSyncQueue: userSync.queue,
      playlistsSyncQueue: playlistsSync.queue
    });

    new DailySchedule(this, 'DailySchedule', {
      stage,
      table,
      eventBus,
      alertsTopic
    });

    cdk.Tags.of(this).add('project', 'agreg');
    cdk.Tags.of(this).add('stage', stage);

    this.userSync = userSync.queue;
    this.videoDetails = videoDetails.queue;
    this.playlistsSync = playlistsSync.queue;

    new cdk.CfnOutput(this, 'EventBusName', {
      value: eventBus.eventBusName
    });
  }
}
