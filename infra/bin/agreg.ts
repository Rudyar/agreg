#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib/core';
import { HealthStack } from '../lib/health-stack';
import { StorageStack } from '../lib/storage-stack';
import { ApiStack } from '../lib/api-stack';
import { AuthStack } from '../lib/auth-stack';

process.loadEnvFile('../.env');

const app = new cdk.App();

const stage = app.node.tryGetContext('stage') ?? process.env['STAGE'];
if (!['dev', 'prod'].includes(stage)) {
  throw new Error(`Invalid stage: ${stage}. Must be one of 'dev' or 'prod'.`);
}

const env = {
  account: process.env['CDK_DEFAULT_ACCOUNT'],
  region: process.env['CDK_DEFAULT_REGION']
};
if (!env.account || !env.region) {
  throw new Error(
    'CDK_DEFAULT_ACCOUNT and CDK_DEFAULT_REGION environment variables must be set.'
  );
}

new HealthStack(app, `HealthStack-${stage}`, {
  stage
});

const storageStack = new StorageStack(app, `StorageStack-${stage}`, {
  stage
});

const authStack = new AuthStack(app, `AuthStack-${stage}`, {
  stage
});

new ApiStack(app, `ApiStack-${stage}`, {
  stage,
  table: storageStack.table,
  userPool: authStack.userPool,
  userPoolClient: authStack.userPoolClient
});
