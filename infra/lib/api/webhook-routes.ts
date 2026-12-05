import * as path from 'path';
import * as cdk from 'aws-cdk-lib';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import type * as sqs from 'aws-cdk-lib/aws-sqs';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { Construct } from 'constructs';
import { getWebHookSecret } from '../shared/google';
import { createLogGroup } from '../shared/logs';

export type WebhookRoutesProps = {
  stage: 'dev' | 'prod';
  table: cdk.aws_dynamodb.ITableV2;
  httpApi: apigwv2.HttpApi;
  videoDetailsQueue: sqs.IQueue;
};

export class WebhookRoutes extends Construct {
  constructor(scope: Construct, id: string, props: WebhookRoutesProps) {
    super(scope, id);

    const { stage, table, httpApi, videoDetailsQueue } = props;
    const fnName = `youtube-webhook-${stage}-agreg`;
    const webhookSecret = getWebHookSecret(this, stage);
    const logGroups = createLogGroup(this, {
      fnName,
      stage
    });

    const fn = new NodejsFunction(this, 'Fn', {
      functionName: fnName,
      entry: path.join(
        import.meta.dirname,
        '../../../apps/api/src/youtube/entrypoints/webhooks-handler.ts'
      ),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      logGroup: logGroups,
      loggingFormat: lambda.LoggingFormat.JSON,
      memorySize: 256,
      timeout: cdk.Duration.seconds(5),
      environment: {
        STAGE: stage,
        TABLE_NAME: table.tableName,
        VIDEO_DETAILS_QUEUE_URL: videoDetailsQueue.queueUrl,
        WEBHOOK_SECRET_PARAM_NAME: webhookSecret.parameterName
      },
      bundling: { minify: true }
    });

    // Public route for YouTube webhook verification and notifications
    const routes = httpApi.addRoutes({
      path: '/youtube/webhook',
      methods: [apigwv2.HttpMethod.GET, apigwv2.HttpMethod.POST],
      integration: new HttpLambdaIntegration('WebhookIntegration', fn),
      authorizer: new apigwv2.HttpNoneAuthorizer(),
      authorizationScopes: []
    });
    // Set throttling limits for the webhook route
    const cfnStage = httpApi.defaultStage?.node
      .defaultChild as apigwv2.CfnStage;
    const limits = { ThrottlingRateLimit: 5, ThrottlingBurstLimit: 10 };
    cfnStage.addPropertyOverride('RouteSettings', {
      ['GET /youtube/webhook']: limits,
      ['POST /youtube/webhook']: limits
    });
    for (const route of routes) {
      cfnStage.node.addDependency(route);
    }

    webhookSecret.grantRead(fn);
    table.grant(fn, 'dynamodb:UpdateItem');
    videoDetailsQueue.grantSendMessages(fn);
  }
}
