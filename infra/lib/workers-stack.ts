import * as path from 'path';
import * as cdk from 'aws-cdk-lib';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as logs from 'aws-cdk-lib/aws-logs';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type * as sqs from 'aws-cdk-lib/aws-sqs';
import * as subs from 'aws-cdk-lib/aws-sns-subscriptions';
import * as sns from 'aws-cdk-lib/aws-sns';
import type { Construct } from 'constructs';
import { QueueWorker } from './workers/queue-worker';
import {
  getGoogleSecrets,
  getWebHookSecret,
  getWebhookUrl,
  getYoutubeApiKey
} from './shared/google';

export type WorkersStackProps = {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  googleClientId: string;
  alertEmail: string;
} & cdk.StackProps;

export class WorkersStack extends cdk.Stack {
  public readonly userSync: sqs.IQueue;
  public readonly videoDetails: sqs.IQueue;

  constructor(scope: Construct, id: string, props: WorkersStackProps) {
    super(scope, id, props);

    const { stage, table, googleClientId, alertEmail } = props;
    const { googleClientSecret, googleTokenKey } = getGoogleSecrets(
      this,
      stage
    );
    const alertTopic = new sns.Topic(this, 'Alerts', {
      topicName: `alerts-${stage}-agreg`
    });
    alertTopic.addSubscription(new subs.EmailSubscription(alertEmail));

    const eventBus = new events.EventBus(this, 'EventBus', {
      eventBusName: `agreg-${stage}`
    });

    // === VIDEO DETAILS WORKER === //
    const youtubeApiKey = getYoutubeApiKey(this, stage);
    const videoDetails = new QueueWorker(this, 'VideoDetails', {
      stage,
      name: 'video-details',
      entry: path.join(
        import.meta.dirname,
        '../../apps/api/src/youtube/videos/entrypoints/video-details-worker.ts'
      ),
      alertsTopic: alertTopic,
      timeout: cdk.Duration.seconds(30),
      memorySize: 512,
      batchSize: 10,
      maxConcurrency: 2,
      environment: {
        TABLE_NAME: table.tableName,
        YOUTUBE_API_KEY_PARAM_NAME: youtubeApiKey.parameterName
      }
    });

    table.grant(
      videoDetails.fn,
      'dynamodb:BatchGetItem',
      'dynamodb:PutItem',
      'dynamodb:UpdateItem',
      'dynamodb:Query',
      'dynamodb:BatchWriteItem'
    );
    youtubeApiKey.grantRead(videoDetails.fn);

    // === USER SYNC WORKER === //
    const userSync = new QueueWorker(this, 'UserSync', {
      stage,
      name: 'user-sync',
      entry: path.join(
        import.meta.dirname,
        '../../apps/api/src/youtube/sync/entrypoints/user-sync-worker.ts'
      ),
      alertsTopic: alertTopic,
      timeout: cdk.Duration.minutes(2),
      memorySize: 256,
      batchSize: 1,
      maxConcurrency: 2,
      environment: {
        TABLE_NAME: table.tableName,
        GOOGLE_CLIENT_ID: googleClientId,
        GOOGLE_CLIENT_SECRET_PARAM_NAME: googleClientSecret.parameterName,
        GOOGLE_TOKEN_KEY_PARAM_NAME: googleTokenKey.parameterName,
        VIDEO_DETAILS_QUEUE_URL: videoDetails.queue.queueUrl,
        YOUTUBE_API_KEY_PARAM_NAME: youtubeApiKey.parameterName,
        CREATOR_RECHECK_MINUTES: '180',
        EVENT_BUS_NAME: eventBus.eventBusName
      }
    });

    table.grant(
      userSync.fn,
      'dynamodb:GetItem',
      'dynamodb:BatchGetItem',
      'dynamodb:PutItem',
      'dynamodb:UpdateItem',
      'dynamodb:DeleteItem',
      'dynamodb:Query',
      'dynamodb:BatchWriteItem'
    );

    videoDetails.queue.grantSendMessages(userSync.fn);
    youtubeApiKey.grantRead(userSync.fn);
    googleClientSecret.grantRead(userSync.fn);
    googleTokenKey.grantRead(userSync.fn);
    eventBus.grantPutEventsTo(userSync.fn);

    // === HUB JOCS WORKER === //
    const webhookUrl = getWebhookUrl(this, stage);
    const webhookSecret = getWebHookSecret(this, stage);
    const hubJobs = new QueueWorker(this, 'HubJobs', {
      stage,
      name: 'hub-jobs',
      entry: path.join(
        import.meta.dirname,
        '../../apps/api/src/youtube/webhook/entrypoints/hub-jobs-worker.ts'
      ),
      alertsTopic: alertTopic,
      timeout: cdk.Duration.minutes(1),
      memorySize: 256,
      batchSize: 10,
      maxConcurrency: 2,
      deliveryDelay: cdk.Duration.seconds(30),
      environment: {
        TABLE_NAME: table.tableName,
        WEBHOOK_URL_PARAM_NAME: webhookUrl.parameterName,
        WEBHOOK_SECRET_PARAM_NAME: webhookSecret.parameterName
      }
    });

    table.grant(
      hubJobs.fn,
      'dynamodb:GetItem',
      'dynamodb:UpdateItem',
      'dynamodb:Query'
    );
    webhookUrl.grantRead(hubJobs.fn);
    webhookSecret.grantRead(hubJobs.fn);

    // === EVENT RULES === //
    new events.Rule(this, 'CreatorFollowersChangedRule', {
      ruleName: `creator-followers-changed-${stage}-agreg`,
      eventBus,
      eventPattern: {
        source: ['agreg.youtube'],
        detailType: ['CreatorFollowersChanged']
      },
      targets: [
        new targets.SqsQueue(hubJobs.queue, {
          message: events.RuleTargetInput.fromEventPath('$.detail')
        })
      ]
    });
    // Daily job
    new events.Rule(this, 'UserSyncDueRule', {
      ruleName: `user-sync-due-${stage}-agreg`,
      eventBus,
      eventPattern: {
        source: ['agreg.job'],
        detailType: ['UserSyncDue']
      },
      targets: [
        new targets.SqsQueue(userSync.queue, {
          message: events.RuleTargetInput.fromEventPath('$.detail')
        })
      ]
    });

    if (stage === 'dev') {
      const busLogs = new logs.LogGroup(this, 'EventBusLogs', {
        logGroupName: `/aws/events/agreg-${stage}`,
        retention: logs.RetentionDays.ONE_DAY,
        removalPolicy: cdk.RemovalPolicy.DESTROY
      });
      new events.Rule(this, 'LogAllEventsRule', {
        ruleName: `log-all-events-${stage}-agreg`,
        eventBus,
        eventPattern: {
          source: events.Match.prefix('agreg')
        },
        targets: [new targets.CloudWatchLogGroup(busLogs)]
      });
    }

    cdk.Tags.of(this).add('project', 'agreg');
    cdk.Tags.of(this).add('stage', stage);

    this.userSync = userSync.queue;
    this.videoDetails = videoDetails.queue;

    new cdk.CfnOutput(this, 'EventBusName', {
      value: eventBus.eventBusName
    });
  }
}
