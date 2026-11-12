import * as path from 'path';
import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import type { Construct } from 'constructs';

export interface HealthStackProps extends cdk.StackProps {
  stage: 'dev' | 'prod';
}

export class HealthStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: HealthStackProps) {
    super(scope, id, props);

    const { stage } = props;
    const fnName = `health-${stage}-agreg`;

    const logGroups = new logs.LogGroup(this, `${fnName}-log-group`, {
      logGroupName: `${fnName}-log-group`,
      retention:
        stage === 'dev'
          ? logs.RetentionDays.ONE_DAY
          : logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY
    });

    const fn = new NodejsFunction(this, fnName, {
      functionName: fnName,
      entry: path.join(
        import.meta.dirname,
        '../../apps/api/src/handlers/health.ts'
      ),
      handler: 'handler',
      runtime: cdk.aws_lambda.Runtime.NODEJS_24_X,
      architecture: cdk.aws_lambda.Architecture.ARM_64,
      logGroup: logGroups,
      memorySize: 128,
      timeout: cdk.Duration.seconds(5),
      environment: { STAGE: stage },
      loggingFormat: lambda.LoggingFormat.JSON,
      bundling: { minify: true },
    });

    cdk.Tags.of(fn).add('project', 'agreg');
    cdk.Tags.of(fn).add('stage', stage);

    new cdk.CfnOutput(this, `${fnName}-arn`, { value: fn.functionName });
  }
}
