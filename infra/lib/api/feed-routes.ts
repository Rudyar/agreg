import * as path from 'path';
import * as cdk from 'aws-cdk-lib';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { Construct } from 'constructs';
import { createLogGroup } from '../shared/logs';

export type FeedRoutesProps = {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  httpApi: apigwv2.HttpApi;
};

export class FeedRoutes extends Construct {
  constructor(scope: Construct, id: string, props: FeedRoutesProps) {
    super(scope, id);

    const { stage, table, httpApi } = props;
    const fnName = `feed-${stage}-agreg`;

    const logGroups = createLogGroup(this, {
      fnName,
      stage
    });

    const fn = new NodejsFunction(this, 'Fn', {
      functionName: fnName,
      entry: path.join(
        import.meta.dirname,
        '../../../apps/api/src/feed/entrypoints/feed-handler.ts'
      ),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      logGroup: logGroups,
      loggingFormat: lambda.LoggingFormat.JSON,
      memorySize: 256,
      timeout: cdk.Duration.seconds(10),
      environment: {
        STAGE: stage,
        TABLE_NAME: table.tableName
      },
      bundling: { minify: true }
    });

    httpApi.addRoutes({
      path: '/feed',
      methods: [apigwv2.HttpMethod.GET],
      integration: new HttpLambdaIntegration('Int', fn)
    });

    table.grant(
      fn,
      'dynamodb:Query',
      'dynamodb:GetItem',
      'dynamodb:BatchGetItem'
    );
  }
}
