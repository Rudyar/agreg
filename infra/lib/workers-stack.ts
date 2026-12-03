import * as path from 'path';
import * as cdk from 'aws-cdk-lib';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type * as sqs from 'aws-cdk-lib/aws-sqs';
import * as subs from 'aws-cdk-lib/aws-sns-subscriptions';
import * as sns from 'aws-cdk-lib/aws-sns';
import type { Construct } from 'constructs';
import { QueueWorker } from './workers/queue-worker';
import { getGoogleSecrets } from './shared/google';

export type WorkersStackProps = {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  googleClientId: string;
  alertEmail: string;
} & cdk.StackProps;

export class WorkersStack extends cdk.Stack {
  public readonly userSyncQueue: sqs.IQueue;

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

    // === USER SYNC WORKER === //
    const userSyncQueue = new QueueWorker(this, 'UserSync', {
      stage,
      name: 'user-sync',
      entry: path.join(
        import.meta.dirname,
        '../../apps/api/src/youtube/user-sync.worker.ts'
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
        GOOGLE_TOKEN_KEY_PARAM_NAME: googleTokenKey.parameterName
      }
    });

    table.grant(
      userSyncQueue.fn,
      'dynamodb:GetItem',
      'dynamodb:PutItem',
      'dynamodb:UpdateItem',
      'dynamodb:DeleteItem',
      'dynamodb:Query',
      'dynamodb:BatchWriteItem'
    );

    googleClientSecret.grantRead(userSyncQueue.fn);
    googleTokenKey.grantRead(userSyncQueue.fn);

    cdk.Tags.of(this).add('project', 'agreg');
    cdk.Tags.of(this).add('stage', stage);

    this.userSyncQueue = userSyncQueue.queue;
  }
}
