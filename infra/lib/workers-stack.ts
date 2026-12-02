import * as cdk from 'aws-cdk-lib';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type * as sqs from 'aws-cdk-lib/aws-sqs';
import type { Construct } from 'constructs';
import { UserSyncWorker } from './workers/user-sync-worker';

export type WorkersStackProps = {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  googleClientId: string;
} & cdk.StackProps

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
