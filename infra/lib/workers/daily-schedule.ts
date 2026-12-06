import * as cdk from 'aws-cdk-lib';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as actions from 'aws-cdk-lib/aws-cloudwatch-actions';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type * as events from 'aws-cdk-lib/aws-events';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { Schedule, ScheduleExpression } from 'aws-cdk-lib/aws-scheduler';
import { LambdaInvoke } from 'aws-cdk-lib/aws-scheduler-targets';
import type * as sns from 'aws-cdk-lib/aws-sns';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import { Construct } from 'constructs';
import { createLogGroup } from '../shared/logs';
import { apiEntry } from '../shared/paths';

export type DailyScheduleProps = {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  eventBus: events.IEventBus;
  alertsTopic: sns.ITopic;
};

export class DailySchedule extends Construct {
  public readonly fn: NodejsFunction;

  constructor(scope: Construct, id: string, props: DailyScheduleProps) {
    super(scope, id);

    const { stage, table, eventBus, alertsTopic } = props;
    const fnName = `youtube-schedule-${stage}-agreg`;

    const fn = new NodejsFunction(this, 'Fn', {
      functionName: fnName,
      entry: apiEntry('youtube/sync/entrypoints/schedule-handler.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      logGroup: createLogGroup(this, { fnName, stage }),
      loggingFormat: lambda.LoggingFormat.JSON,
      memorySize: 256,
      timeout: cdk.Duration.minutes(1),
      environment: {
        STAGE: stage,
        TABLE_NAME: table.tableName,
        EVENT_BUS_NAME: eventBus.eventBusName
      },
      bundling: { minify: true }
    });

    table.grantReadData(fn);
    table.grant(fn, 'dynamodb:PutItem');
    eventBus.grantPutEventsTo(fn);

    const dlq = new sqs.Queue(this, 'Dlq', {
      queueName: `youtube-schedule-dlq-${stage}-agreg`,
      retentionPeriod: cdk.Duration.days(14),
      enforceSSL: true
    });

    const role = new iam.Role(this, 'Role', {
      assumedBy: new iam.ServicePrincipal('scheduler.amazonaws.com')
    });
    fn.grantInvoke(role);

    new Schedule(this, 'Schedule', {
      scheduleName: `youtube-daily-${stage}-agreg`,
      schedule: ScheduleExpression.cron({
        minute: '0',
        hour: '3',
        timeZone: cdk.TimeZone.EUROPE_PARIS
      }),
      target: new LambdaInvoke(fn, {
        role,
        deadLetterQueue: dlq,
        retryAttempts: 3,
        maxEventAge: cdk.Duration.minutes(30)
      }),
      enabled: false // turned on in 12.12, after a manual run
    });

    const alarmAction = new actions.SnsAction(alertsTopic);

    fn.metricErrors({ period: cdk.Duration.days(1) })
      .createAlarm(this, 'ErrorsAlarm', {
        alarmName: `youtube-schedule-errors-alarm-${stage}-agreg`,
        threshold: 1,
        comparisonOperator:
          cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
        evaluationPeriods: 1,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING
      })
      .addAlarmAction(alarmAction);

    dlq
      .metricApproximateNumberOfMessagesVisible({
        period: cdk.Duration.minutes(1),
        statistic: 'max'
      })
      .createAlarm(this, 'DlqAlarm', {
        alarmName: `youtube-schedule-dlq-alarm-${stage}-agreg`,
        threshold: 0,
        comparisonOperator:
          cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
        evaluationPeriods: 1,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING
      })
      .addAlarmAction(alarmAction);

    this.fn = fn;
  }
}
