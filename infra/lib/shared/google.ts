import * as ssm from 'aws-cdk-lib/aws-ssm';
import type { Construct } from 'constructs';

export function getGoogleSecrets(scope: Construct, stage: 'dev' | 'prod') {
  const googleClientSecret = ssm.StringParameter.fromStringParameterName(
    scope,
    'GoogleClientSecret',
    `/agreg/${stage}/google/client-secret`
  );
  const googleTokenKey = ssm.StringParameter.fromStringParameterName(
    scope,
    'TokenKey',
    `/agreg/${stage}/youtube/token-key`
  );

  return { googleClientSecret, googleTokenKey };
}

export function getYoutubeApiKey(scope: Construct, stage: 'dev' | 'prod') {
  return ssm.StringParameter.fromStringParameterName(
    scope,
    'YoutubeApiKey',
    `/agreg/${stage}/youtube/api-key`
  );
}
export function getWebHookSecret(scope: Construct, stage: 'dev' | 'prod') {
  return ssm.StringParameter.fromStringParameterName(
    scope,
    'WebHookSecret',
    `/agreg/${stage}/youtube/webhook-secret`
  );
}
export function getWebhookUrl(scope: Construct, stage: 'dev' | 'prod') {
  return ssm.StringParameter.fromStringParameterName(
    scope,
    'WebhookUrl',
    `/agreg/${stage}/youtube/webhook-url`
  );
}
