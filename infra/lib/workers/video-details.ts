import * as cdk from 'aws-cdk-lib';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type * as sns from 'aws-cdk-lib/aws-sns';
import type * as ssm from 'aws-cdk-lib/aws-ssm';
import type { Construct } from 'constructs';
import { QueueWorker } from './queue-worker';
import { apiEntry } from '../shared/paths';

export type VideoDetailsWorkerProps = {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  alertsTopic: sns.ITopic;
  youtubeApiKey: ssm.IStringParameter;
};

export function createVideoDetailsWorker(
  scope: Construct,
  props: VideoDetailsWorkerProps
): QueueWorker {
  const { stage, table, alertsTopic, youtubeApiKey } = props;

  const worker = new QueueWorker(scope, 'VideoDetails', {
    stage,
    name: 'video-details',
    entry: apiEntry('youtube/videos/entrypoints/video-details-worker.ts'),
    alertsTopic,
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
    worker.fn,
    'dynamodb:BatchGetItem',
    'dynamodb:PutItem',
    'dynamodb:UpdateItem',
    'dynamodb:Query',
    'dynamodb:BatchWriteItem'
  );
  youtubeApiKey.grantRead(worker.fn);

  return worker;
}
