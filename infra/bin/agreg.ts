#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib/core';
import { HealthStack } from '../lib/health-stack';
import { StorageStack } from '../lib/storage-stack';
import { ApiStack } from '../lib/api-stack';
import { AuthStack } from '../lib/auth-stack';
import { WorkersStack } from '../lib/workers-stack';
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { WebStack } from '../lib/web-stack';
import { existsSync } from 'node:fs';
import { PipelineStack } from '../lib/pipeline-stack';

if (existsSync('../.env')) process.loadEnvFile('../.env');

const app = new cdk.App();
const webOrigins = ['http://localhost:5173', process.env['WEB_ORIGIN']].filter(
  (origin): origin is string => Boolean(origin)
);

// tryGetContext returns any: read it as unknown, then narrow to the stage.
const stage: unknown = app.node.tryGetContext('stage') ?? process.env['STAGE'];
if (stage !== 'dev' && stage !== 'prod') {
  throw new Error(
    `Invalid stage: ${String(stage)}. Must be one of 'dev' or 'prod'.`
  );
}

const env = {
  account: process.env['CDK_DEFAULT_ACCOUNT'],
  region: process.env['CDK_DEFAULT_REGION'],
  googleClientId: process.env['GOOGLE_CLIENT_ID'],
  alertEmail: process.env['ALERT_EMAIL']
};
if (!env.account || !env.region || !env.googleClientId || !env.alertEmail) {
  throw new Error('Required environment variables must be set.');
}

const ssmClient = new SSMClient({ region: env.region });
const { Parameter } = await ssmClient.send(
  new GetParameterCommand({
    Name: `/agreg/${stage}/google/client-secret`,
    WithDecryption: true
  })
);
const googleClientSecret = Parameter?.Value;
if (!googleClientSecret) {
  throw new Error(`Missing /agreg/${stage}/google/client-secret in SSM.`);
}

new HealthStack(app, `HealthStack-${stage}`, {
  stage
});

const storageStack = new StorageStack(app, `StorageStack-${stage}`, {
  stage
});

const workersStack = new WorkersStack(app, `WorkersStack-${stage}`, {
  stage,
  table: storageStack.table,
  googleClientId: env.googleClientId,
  alertEmail: env.alertEmail
});

const authStack = new AuthStack(app, `AuthStack-${stage}`, {
  stage,
  googleClientId: env.googleClientId,
  googleClientSecret,
  webOrigins
});

const apiStack = new ApiStack(app, `ApiStack-${stage}`, {
  stage,
  table: storageStack.table,
  webOrigins,
  userPool: authStack.userPool,
  userPoolClient: authStack.userPoolClient,
  googleClientId: env.googleClientId,
  userSyncQueue: workersStack.userSync,
  videoDetailsQueue: workersStack.videoDetails,
  playlistsSyncQueue: workersStack.playlistsSync
});

new WebStack(app, `WebStack-${stage}`, {
  stage,
  httpApi: apiStack.httpApi
});

new PipelineStack(app, `PipelineStack`, {
  stage
});
