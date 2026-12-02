import * as path from 'path';
import * as cdk from 'aws-cdk-lib';
import * as logs from 'aws-cdk-lib/aws-logs';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { Construct } from 'constructs';

export type YoutubeRoutesProps = {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  httpApi: apigwv2.HttpApi;
  googleClientId: string;
  userSyncQueue: cdk.aws_sqs.IQueue;
};

export class YoutubeRoutes extends Construct {
  constructor(scope: Construct, id: string, props: YoutubeRoutesProps) {
    super(scope, id);

    const { stage, table, httpApi, googleClientId, userSyncQueue } = props;
    const fnName = `youtube-${stage}-agreg`;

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
        stage === 'dev'
          ? logs.RetentionDays.ONE_DAY
          : logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY
    });

    const fn = new NodejsFunction(this, 'Fn', {
      functionName: fnName,
      entry: path.join(
        import.meta.dirname,
        '../../../apps/api/src/youtube/youtube.handler.ts'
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
        TABLE_NAME: table.tableName,
        GOOGLE_CLIENT_ID: googleClientId,
        GOOGLE_CLIENT_SECRET_PARAM_NAME: googleClientSecret.parameterName,
        GOOGLE_TOKEN_KEY_PARAM_NAME: googleTokenKey.parameterName,
        YOUTUBE_REDIRECT_URIS: 'http://localhost:5173/youtube/callback',
        USER_SYNC_QUEUE_URL: userSyncQueue.queueUrl
      },
      bundling: { minify: true }
    });

    const integration = new HttpLambdaIntegration('YoutubeIntegration', fn);

    const { GET, POST, DELETE } = apigwv2.HttpMethod;
    const routes: [path: string, methods: apigwv2.HttpMethod[]][] = [
      ['/youtube/connect', [POST]],
      ['/youtube/callback', [POST]],
      ['/youtube/connection', [GET, DELETE]],
      ['/youtube/subscriptions', [GET]],
      ['/youtube/sync', [GET, POST]]
    ];

    for (const [routePath, methods] of routes) {
      httpApi.addRoutes({ path: routePath, methods, integration });
    }

    table.grant(
      fn,
      'dynamodb:GetItem',
      'dynamodb:PutItem',
      'dynamodb:UpdateItem',
      'dynamodb:DeleteItem',
      'dynamodb:Query',
      'dynamodb:BatchGetItem'
    );

    googleClientSecret.grantRead(fn);
    googleTokenKey.grantRead(fn);
    userSyncQueue.grantSendMessages(fn);
  }
}
