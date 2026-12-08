import * as cdk from 'aws-cdk-lib';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { Construct } from 'constructs';
import { createLogGroup } from '../shared/logs';
import { apiEntry } from '../shared/paths';

export type ProgressRoutesProps = {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  httpApi: apigwv2.HttpApi;
};

export class ProgressRoutes extends Construct {
  constructor(scope: Construct, id: string, props: ProgressRoutesProps) {
    super(scope, id);

    const { stage, table, httpApi } = props;
    const fnName = `progress-${stage}-agreg`;

    const logGroups = createLogGroup(this, {
      fnName,
      stage
    });

    const fn = new NodejsFunction(this, 'Fn', {
      functionName: fnName,
      entry: apiEntry('progress/entrypoints/progress-handler.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      logGroup: logGroups,
      loggingFormat: lambda.LoggingFormat.JSON,
      memorySize: 128,
      timeout: cdk.Duration.seconds(5),
      environment: {
        STAGE: stage,
        TABLE_NAME: table.tableName
      },
      bundling: { minify: true }
    });

    httpApi.addRoutes({
      path: '/progress/{source}/{externalId}',
      methods: [apigwv2.HttpMethod.PUT],
      integration: new HttpLambdaIntegration('Int', fn)
    });

    table.grant(fn, 'dynamodb:UpdateItem', 'dynamodb:BatchGetItem');
  }
}
