import * as path from 'path';
import * as cdk from 'aws-cdk-lib';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type * as sqs from 'aws-cdk-lib/aws-sqs';
import * as subs from 'aws-cdk-lib/aws-sns-subscriptions';
import * as sns from 'aws-cdk-lib/aws-sns';
import type { Construct } from 'constructs';
import { QueueWorker } from './workers/queue-worker';
import { getGoogleSecrets, getYoutubeApiKey } from './shared/google';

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
        CREATOR_RECHECK_MINUTES: '180'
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

    cdk.Tags.of(this).add('project', 'agreg');
    cdk.Tags.of(this).add('stage', stage);

    this.userSync = userSync.queue;
    this.videoDetails = videoDetails.queue;
  }
}
