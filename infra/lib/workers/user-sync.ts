import * as cdk from 'aws-cdk-lib';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type * as events from 'aws-cdk-lib/aws-events';
import type * as sns from 'aws-cdk-lib/aws-sns';
import type * as sqs from 'aws-cdk-lib/aws-sqs';
import type * as ssm from 'aws-cdk-lib/aws-ssm';
import type { Construct } from 'constructs';
import { QueueWorker } from './queue-worker';
import { apiEntry } from '../shared/paths';
import { getGoogleSecrets } from '../shared/google';

export type UserSyncWorkerProps = {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  alertsTopic: sns.ITopic;
  eventBus: events.IEventBus;
  googleClientId: string;
  youtubeApiKey: ssm.IStringParameter;
  videoDetailsQueue: sqs.IQueue;
};

export function createUserSyncWorker(
  scope: Construct,
  props: UserSyncWorkerProps
): QueueWorker {
  const {
    stage,
    table,
    alertsTopic,
    eventBus,
    googleClientId,
    youtubeApiKey,
    videoDetailsQueue
  } = props;
  const { googleClientSecret, googleTokenKey } = getGoogleSecrets(scope, stage);

  const worker = new QueueWorker(scope, 'UserSync', {
    stage,
    name: 'user-sync',
    entry: apiEntry('youtube/sync/entrypoints/user-sync-worker.ts'),
    alertsTopic,
    timeout: cdk.Duration.minutes(2),
    memorySize: 256,
    batchSize: 1,
    maxConcurrency: 2,
    environment: {
      TABLE_NAME: table.tableName,
      GOOGLE_CLIENT_ID: googleClientId,
      GOOGLE_CLIENT_SECRET_PARAM_NAME: googleClientSecret.parameterName,
      GOOGLE_TOKEN_KEY_PARAM_NAME: googleTokenKey.parameterName,
      VIDEO_DETAILS_QUEUE_URL: videoDetailsQueue.queueUrl,
      YOUTUBE_API_KEY_PARAM_NAME: youtubeApiKey.parameterName,
      CREATOR_RECHECK_MINUTES: '1440',
      EVENT_BUS_NAME: eventBus.eventBusName
    }
  });

  table.grant(
    worker.fn,
    'dynamodb:GetItem',
    'dynamodb:BatchGetItem',
    'dynamodb:PutItem',
    'dynamodb:UpdateItem',
    'dynamodb:DeleteItem',
    'dynamodb:Query',
    'dynamodb:BatchWriteItem'
  );
  videoDetailsQueue.grantSendMessages(worker.fn);
  youtubeApiKey.grantRead(worker.fn);
  googleClientSecret.grantRead(worker.fn);
  googleTokenKey.grantRead(worker.fn);
  eventBus.grantPutEventsTo(worker.fn);

  return worker;
}
