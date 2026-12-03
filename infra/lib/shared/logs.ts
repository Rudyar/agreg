import type { Construct } from 'constructs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as cdk from 'aws-cdk-lib';

export function createLogGroup(
  scope: Construct,
  props: { fnName: string; stage: 'dev' | 'prod' }
): logs.LogGroup {
  return new logs.LogGroup(scope, 'LogsGroup', {
    logGroupName: `${props.fnName}-log-group`,
    retention:
      props.stage === 'dev'
        ? logs.RetentionDays.ONE_DAY
        : logs.RetentionDays.ONE_WEEK,
    removalPolicy: cdk.RemovalPolicy.DESTROY
  });
}
