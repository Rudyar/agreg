import * as cdk from 'aws-cdk-lib';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { Construct } from 'constructs';
import { createLogGroup } from '../shared/logs';
import { apiEntry } from '../shared/paths';

export type LibraryRoutesProps = {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  httpApi: apigwv2.HttpApi;
  playlistsSyncQueue: cdk.aws_sqs.IQueue;
};

export class LibraryRoutes extends Construct {
  constructor(scope: Construct, id: string, props: LibraryRoutesProps) {
    super(scope, id);

    const { stage, table, httpApi, playlistsSyncQueue } = props;
    const fnName = `library-${stage}-agreg`;

    const logGroups = createLogGroup(this, {
      fnName,
      stage
    });

    const fn = new NodejsFunction(this, 'Fn', {
      functionName: fnName,
      entry: apiEntry('library/entrypoints/library-handler.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      logGroup: logGroups,
      loggingFormat: lambda.LoggingFormat.JSON,
      memorySize: 256,
      timeout: cdk.Duration.seconds(10),
      environment: {
        STAGE: stage,
        TABLE_NAME: table.tableName,
        PLAYLISTS_SYNC_QUEUE_URL: playlistsSyncQueue.queueUrl
      },
      bundling: { minify: true }
    });

    const integration = new HttpLambdaIntegration('LibraryIntegration', fn);

    httpApi.addRoutes({
      path: '/library/collections',
      methods: [apigwv2.HttpMethod.GET],
      integration
    });

    // Load items for a specific source (youtube, spotify, etc.) and externalId (playlistId, channelId, etc.)
    httpApi.addRoutes({
      path: '/library/collections/{source}/{externalId}/items',
      methods: [apigwv2.HttpMethod.GET],
      integration
    });

    httpApi.addRoutes({
      path: '/library/refresh',
      methods: [apigwv2.HttpMethod.POST],
      integration
    });

    table.grant(
      fn,
      'dynamodb:GetItem',
      'dynamodb:PutItem',
      'dynamodb:DeleteItem',
      'dynamodb:Query',
      'dynamodb:BatchGetItem'
    );

    playlistsSyncQueue.grantSendMessages(fn);
  }
}
