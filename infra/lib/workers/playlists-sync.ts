import * as cdk from 'aws-cdk-lib';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type * as sns from 'aws-cdk-lib/aws-sns';
import type * as ssm from 'aws-cdk-lib/aws-ssm';
import type { Construct } from 'constructs';
import { QueueWorker } from './queue-worker';
import { apiEntry } from '../shared/paths';

export type PlaylistsSyncWorkerProps = {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  alertsTopic: sns.ITopic;
  googleClientId: string;
  googleClientSecret: ssm.IStringParameter;
  googleTokenKey: ssm.IStringParameter;
};

export function createPlaylistsSyncWorker(
  scope: Construct,
  props: PlaylistsSyncWorkerProps
): QueueWorker {
  const {
    stage,
    table,
    alertsTopic,
    googleClientId,
    googleClientSecret,
    googleTokenKey
  } = props;

  const worker = new QueueWorker(scope, 'PlaylistsSync', {
    stage,
    name: 'playlists-sync',
    entry: apiEntry('youtube/playlists/entrypoints/playlists-sync-worker.ts'),
    alertsTopic,
    timeout: cdk.Duration.minutes(2),
    memorySize: 256,
    batchSize: 1,
    maxConcurrency: 2,
    environment: {
      TABLE_NAME: table.tableName,
      GOOGLE_CLIENT_ID: googleClientId,
      GOOGLE_CLIENT_SECRET_PARAM_NAME: googleClientSecret.parameterName,
      GOOGLE_TOKEN_KEY_PARAM_NAME: googleTokenKey.parameterName
    }
  });

  table.grant(
    worker.fn,
    'dynamodb:GetItem', // connection row
    'dynamodb:UpdateItem', // saveItem, library status, needs_reconnect
    'dynamodb:Query', // list the stored collections
    'dynamodb:BatchGetItem', // which Items already exist
    'dynamodb:BatchWriteItem' // put and delete collection rows
  );
  googleClientSecret.grantRead(worker.fn);
  googleTokenKey.grantRead(worker.fn);

  return worker;
}
