import * as cdk from 'aws-cdk-lib';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import type { Construct } from 'constructs';
import { FeedRoutes } from './api/feed-routes';
import { HttpUserPoolAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { YoutubeRoutes } from './api/youtube-routes';
import { WebhookRoutes } from './api/webhook-routes';

export type ApiStackProps = {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  userPool: cdk.aws_cognito.IUserPool;
  userPoolClient: cdk.aws_cognito.IUserPoolClient;
  googleClientId: string;
  userSyncQueue: cdk.aws_sqs.IQueue;
  videoDetailsQueue: cdk.aws_sqs.IQueue;
} & cdk.StackProps;

export class ApiStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const { stage, table } = props;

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
          apigwv2.CorsHttpMethod.DELETE
        ]
      }
    });

    // === FEED LAMBDA === //
    new FeedRoutes(this, 'Feed', {
      stage,
      table,
      httpApi
    });

    // === YOUTUBE LAMBDA === //
    new YoutubeRoutes(this, 'Youtube', {
      stage,
      table,
      httpApi,
      googleClientId: props.googleClientId,
      userSyncQueue: props.userSyncQueue
    });

    // === WEBHOOK LAMBDA === //
    new WebhookRoutes(this, 'Webhook', {
      stage,
      table,
      httpApi,
      videoDetailsQueue: props.videoDetailsQueue
    });

    cdk.Tags.of(this).add('project', 'agreg');
    cdk.Tags.of(this).add('stage', stage);

    new ssm.StringParameter(this, 'WebhookUrlParam', {
      parameterName: `/agreg/${stage}/youtube/webhook-url`,
      stringValue: `${httpApi.apiEndpoint}/youtube/webhook`,
      description: 'Callback URL sent to the WebSub hub'
    });

    new cdk.CfnOutput(this, 'ApiUrl', { value: httpApi.apiEndpoint });
    new cdk.CfnOutput(this, 'WebhookUrl', {
      value: `${httpApi.apiEndpoint}/youtube/webhook`
    });
  }
}
