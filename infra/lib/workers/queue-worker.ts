import * as cdk from 'aws-cdk-lib';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import type * as sns from 'aws-cdk-lib/aws-sns';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { Construct } from 'constructs';
import { SqsEventSource } from 'aws-cdk-lib/aws-lambda-event-sources';
import { createLogGroup } from '../shared/logs';

export type QueueWorkerProps = {
  stage: 'dev' | 'prod';
  name: string;
  entry: string;
  timeout: cdk.Duration;
  memorySize: number;
  batchSize: number;
  maxConcurrency: number;
  deliveryDelay?: cdk.Duration;
  environment: Record<string, string>;
  alertsTopic: sns.ITopic;
};

export class QueueWorker extends Construct {
  public readonly queue: sqs.IQueue;
  public readonly fn: NodejsFunction;

  constructor(scope: Construct, id: string, props: QueueWorkerProps) {
    super(scope, id);

    const fnName = `${props.name}-${props.stage}-agreg`;
    const logGroups = createLogGroup(this, {
      fnName,
      stage: props.stage
    });

    const workerTimeout = props.timeout;
    const dlq = new sqs.Queue(this, 'Dlq', {
      queueName: `${props.name}-dlq-${props.stage}-agreg`,
      retentionPeriod: cdk.Duration.days(14),
      enforceSSL: true
    });

    const queue = new sqs.Queue(this, 'Queue', {
      queueName: `${props.name}-queue-${props.stage}-agreg`,
      visibilityTimeout: cdk.Duration.seconds(workerTimeout.toSeconds() * 6),
      retentionPeriod: cdk.Duration.days(1),
      deliveryDelay: props.deliveryDelay,
      deadLetterQueue: {
        maxReceiveCount: 3,
        queue: dlq
      },
      enforceSSL: true
    });

    const fn = new NodejsFunction(this, 'Fn', {
      functionName: fnName,
      entry: props.entry,
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      logGroup: logGroups,
      loggingFormat: lambda.LoggingFormat.JSON,
      memorySize: props.memorySize,
      timeout: props.timeout,
      environment: {
        STAGE: props.stage,
        ...props.environment
      },
      bundling: { minify: true }
    });

    fn.addEventSource(
      new SqsEventSource(queue, {
        batchSize: props.batchSize,
        reportBatchItemFailures: true,
        maxConcurrency: props.maxConcurrency
      })
    );

    const alarm = dlq
      .metricApproximateNumberOfMessagesVisible({
        period: cdk.Duration.minutes(1),
        statistic: 'max'
      })
      .createAlarm(this, 'DlqAlarm', {
        alarmName: `${props.name}-dlq-alarm-${props.stage}-agreg`,
        threshold: 0,
        comparisonOperator:
          cdk.aws_cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
        evaluationPeriods: 1,
        treatMissingData: cdk.aws_cloudwatch.TreatMissingData.NOT_BREACHING
      });

    alarm.addAlarmAction(
      new cdk.aws_cloudwatch_actions.SnsAction(props.alertsTopic)
    );

    this.queue = queue;
    this.fn = fn;
  }
}
