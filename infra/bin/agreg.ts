#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib/core';
import { HealthStack } from '../lib/health-stack';
import { StorageStack } from '../lib/storage-stack';
import { ApiStack } from '../lib/api-stack';
import { AuthStack } from '../lib/auth-stack';
import { WorkersStack } from '../lib/workers-stack';

process.loadEnvFile('../.env');

const app = new cdk.App();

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
  stage
});

new ApiStack(app, `ApiStack-${stage}`, {
  stage,
  table: storageStack.table,
  userPool: authStack.userPool,
  userPoolClient: authStack.userPoolClient,
  googleClientId: env.googleClientId,
  userSyncQueue: workersStack.userSync,
  videoDetailsQueue: workersStack.videoDetails,
  playlistsSyncQueue: workersStack.playlistsSync
});
