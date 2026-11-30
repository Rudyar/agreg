import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import type { Construct } from 'constructs';
import { FeedRoutes } from './api/feed-routes';
import { HttpUserPoolAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';

export interface ApiStackProps extends cdk.StackProps {
  stage: 'dev' | 'prod';
  table: dynamodb.ITableV2;
  userPool: cdk.aws_cognito.IUserPool;
  userPoolClient: cdk.aws_cognito.IUserPoolClient;
}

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
        allowMethods: [apigwv2.CorsHttpMethod.GET]
      }
    });

    // === FEED LAMBDA === //
    new FeedRoutes(this, 'Feed', {
      stage,
      table,
      httpApi
    });

    cdk.Tags.of(this).add('project', 'agreg');
    cdk.Tags.of(this).add('stage', stage);

    new cdk.CfnOutput(this, 'ApiUrl', { value: httpApi.apiEndpoint });
  }
}
