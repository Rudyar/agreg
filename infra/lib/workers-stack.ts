import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import type { Construct } from 'constructs';
import { UserSyncWorker } from './workers/user-sync-worker';

export interface WorkersStackProps extends cdk.StackProps {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  googleClientId: string;
}

export class WorkersStack extends cdk.Stack {
  public readonly userSyncQueue: sqs.IQueue;

  constructor(scope: Construct, id: string, props: WorkersStackProps) {
    super(scope, id, props);

    const { stage, table, googleClientId } = props;

    // === USER SYNC WORKER === //
    const userSyncQueue = new UserSyncWorker(this, 'UserSync', {
      stage,
      table,
      googleClientId
    });

    cdk.Tags.of(this).add('project', 'agreg');
    cdk.Tags.of(this).add('stage', stage);

    this.userSyncQueue = userSyncQueue.queue;
  }
}
