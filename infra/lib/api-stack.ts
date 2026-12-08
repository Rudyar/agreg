import * as cdk from 'aws-cdk-lib';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import type { Construct } from 'constructs';
import { FeedRoutes } from './api/feed-routes';
import { HttpUserPoolAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { YoutubeRoutes } from './api/youtube-routes';
import { WebhookRoutes } from './api/webhook-routes';
import { LibraryRoutes } from './api/library-routes';
import { ProgressRoutes } from './api/progress-routes';

export type ApiStackProps = {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  webOrigins: string[];
  userPool: cdk.aws_cognito.IUserPool;
  userPoolClient: cdk.aws_cognito.IUserPoolClient;
  googleClientId: string;
  userSyncQueue: cdk.aws_sqs.IQueue;
  videoDetailsQueue: cdk.aws_sqs.IQueue;
  playlistsSyncQueue: cdk.aws_sqs.IQueue;
} & cdk.StackProps;

export class ApiStack extends cdk.Stack {
  public readonly httpApi: apigwv2.IHttpApi;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const { stage, table, webOrigins } = props;

    const authorizer = new HttpUserPoolAuthorizer(
      'CognitoAuthorizer',
      props.userPool,
      {
        userPoolClients: [props.userPoolClient]
      }
    );

    const httpApi = new apigwv2.HttpApi(this, 'HttpApi', {
      apiName: `http-api-agreg-${stage}`,
      description: `HTTP API for ${stage} stage`,
      defaultAuthorizer: authorizer,
      defaultAuthorizationScopes: ['openid'],
      corsPreflight: {
        allowOrigins: ['http://localhost:5173'],
        allowHeaders: ['Content-Type', 'Authorization'],
        allowMethods: [
          apigwv2.CorsHttpMethod.GET,
          apigwv2.CorsHttpMethod.POST,
          apigwv2.CorsHttpMethod.PUT,
          apigwv2.CorsHttpMethod.DELETE
        ]
      }
    });

    // === FEED === //
    new FeedRoutes(this, 'Feed', {
      stage,
      table,
      httpApi
    });

    // === YOUTUBE === //
    new YoutubeRoutes(this, 'Youtube', {
      stage,
      table,
      webOrigins,
      httpApi,
      googleClientId: props.googleClientId,
      userSyncQueue: props.userSyncQueue
    });

    // === WEBHOOK === //
    new WebhookRoutes(this, 'Webhook', {
      stage,
      table,
      httpApi,
      videoDetailsQueue: props.videoDetailsQueue
    });

    // === LIBRARY === //
    new LibraryRoutes(this, 'Library', {
      stage,
      table,
      httpApi,
      playlistsSyncQueue: props.playlistsSyncQueue
    });

    // === PROGRESS === //
    new ProgressRoutes(this, 'Progress', {
      stage,
      table,
      httpApi
    });

    cdk.Tags.of(this).add('project', 'agreg');
    cdk.Tags.of(this).add('stage', stage);

    new ssm.StringParameter(this, 'WebhookUrlParam', {
      parameterName: `/agreg/${stage}/youtube/webhook-url`,
      stringValue: `${httpApi.apiEndpoint}/youtube/webhook`,
      description: 'Callback URL sent to the WebSub hub'
    });

    this.httpApi = httpApi;

    new cdk.CfnOutput(this, 'ApiUrl', { value: httpApi.apiEndpoint });
    new cdk.CfnOutput(this, 'WebhookUrl', {
      value: `${httpApi.apiEndpoint}/youtube/webhook`
    });
  }
}
