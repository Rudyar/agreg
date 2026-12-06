import * as cdk from 'aws-cdk-lib';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type * as sns from 'aws-cdk-lib/aws-sns';
import type { Construct } from 'constructs';
import { QueueWorker } from './queue-worker';
import { apiEntry } from '../shared/paths';
import { getWebHookSecret, getWebhookUrl } from '../shared/google';

export type HubJobsWorkerProps = {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  alertsTopic: sns.ITopic;
};

export function createHubJobsWorker(
  scope: Construct,
  props: HubJobsWorkerProps
): QueueWorker {
  const { stage, table, alertsTopic } = props;
  const webhookUrl = getWebhookUrl(scope, stage);
  const webhookSecret = getWebHookSecret(scope, stage);

  const worker = new QueueWorker(scope, 'HubJobs', {
    stage,
    name: 'hub-jobs',
    entry: apiEntry('youtube/webhook/entrypoints/hub-jobs-worker.ts'),
    alertsTopic,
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
    worker.fn,
    'dynamodb:GetItem',
    'dynamodb:UpdateItem',
    'dynamodb:Query'
  );
  webhookUrl.grantRead(worker.fn);
  webhookSecret.grantRead(worker.fn);

  return worker;
}
