import * as path from 'path';
import * as cdk from 'aws-cdk-lib';
import * as logs from 'aws-cdk-lib/aws-logs';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { Construct } from 'constructs';
import { SqsEventSource } from 'aws-cdk-lib/aws-lambda-event-sources';

export type UserSyncWorkerProps = {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  googleClientId: string;
}

export class UserSyncWorker extends Construct {
  public readonly queue: sqs.IQueue;
  constructor(scope: Construct, id: string, props: UserSyncWorkerProps) {
    super(scope, id);

    const { stage, table, googleClientId } = props;
    const fnName = `user-sync-${stage}-agreg`;
    const googleClientSecret = ssm.StringParameter.fromStringParameterName(
      this,
      'GoogleClientSecret',
      `/agreg/${stage}/google/client-secret`
    );
    const googleTokenKey = ssm.StringParameter.fromStringParameterName(
      this,
      'TokenKey',
      `/agreg/${stage}/youtube/token-key`
    );

    const logGroups = new logs.LogGroup(this, 'LogsGroup', {
      logGroupName: `${fnName}-log-group`,
      retention:
        props.stage === 'dev'
          ? logs.RetentionDays.ONE_DAY
          : logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY
    });

    const workerTimeout = cdk.Duration.minutes(2);

    const userSyncDlq = new sqs.Queue(this, 'Dlq', {
      queueName: `user-sync-dlq-${stage}-agreg`,
      retentionPeriod: cdk.Duration.days(14),
      enforceSSL: true
    });

    const userSyncQueue = new sqs.Queue(this, 'Queue', {
      queueName: `user-sync-queue-${stage}-agreg`,
      visibilityTimeout: cdk.Duration.seconds(workerTimeout.toSeconds() * 6),
      retentionPeriod: cdk.Duration.days(1),
      deadLetterQueue: {
        maxReceiveCount: 3,
        queue: userSyncDlq
      },
      enforceSSL: true
    });

    const fn = new NodejsFunction(this, 'Fn', {
      functionName: fnName,
      entry: path.join(
        import.meta.dirname,
        '../../../apps/api/src/youtube/user-sync.worker.ts'
      ),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      logGroup: logGroups,
      loggingFormat: lambda.LoggingFormat.JSON,
      memorySize: 256,
      timeout: workerTimeout,
      environment: {
        STAGE: stage,
        TABLE_NAME: table.tableName,
        GOOGLE_CLIENT_ID: googleClientId,
        GOOGLE_CLIENT_SECRET_PARAM_NAME: googleClientSecret.parameterName,
        GOOGLE_TOKEN_KEY_PARAM_NAME: googleTokenKey.parameterName
      },
      bundling: { minify: true }
    });

    fn.addEventSource(
      new SqsEventSource(userSyncQueue, {
        batchSize: 1,
        reportBatchItemFailures: true,
        maxConcurrency: 2
      })
    );

    table.grant(
      fn,
      'dynamodb:GetItem',
      'dynamodb:PutItem',
      'dynamodb:UpdateItem',
      'dynamodb:DeleteItem',
      'dynamodb:Query',
      'dynamodb:BatchWriteItem'
    );

    googleClientSecret.grantRead(fn);
    googleTokenKey.grantRead(fn);
    this.queue = userSyncQueue;
  }
}
