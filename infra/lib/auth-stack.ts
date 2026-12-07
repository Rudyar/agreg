import * as cdk from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import type { Construct } from 'constructs';

export type AuthStackProps = {
  stage: 'dev' | 'prod';
  googleClientId: string;
  googleClientSecret: string;
  webOrigins: string[];
} & cdk.StackProps;

export class AuthStack extends cdk.Stack {
  public readonly userPool: cognito.IUserPool;
  public readonly userPoolClient: cognito.IUserPoolClient;

  constructor(scope: Construct, id: string, props: AuthStackProps) {
    super(scope, id, props);

    const { stage, webOrigins } = props;

    const newUserPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: `agreg-${stage}`,
      signInAliases: { email: true },
      selfSignUpEnabled: false,
      removalPolicy:
        stage === 'dev' ? cdk.RemovalPolicy.DESTROY : cdk.RemovalPolicy.RETAIN,
      accountRecovery: cognito.AccountRecovery.NONE,
      featurePlan: cognito.FeaturePlan.ESSENTIALS
    });

    const domain = newUserPool.addDomain('Domain', {
      cognitoDomain: { domainPrefix: `agreg-${stage}` },
      managedLoginVersion: cognito.ManagedLoginVersion.NEWER_MANAGED_LOGIN
    });

    const googleProvider = new cognito.UserPoolIdentityProviderGoogle(
      this,
      'GoogleProvider',
      {
        userPool: newUserPool,
        clientId: props.googleClientId,
        // Read from SSM at synth time. Still plain text in the template:
        // Cognito does not support ssm-secure dynamic references.
        clientSecretValue: cdk.SecretValue.unsafePlainText(
          props.googleClientSecret
        ),
        scopes: ['profile', 'email', 'openid'],
        attributeMapping: {
          email: cognito.ProviderAttribute.GOOGLE_EMAIL,
          fullname: cognito.ProviderAttribute.GOOGLE_NAME,
          profilePicture: cognito.ProviderAttribute.GOOGLE_PICTURE
        }
      }
    );

    this.userPoolClient = newUserPool.addClient('WebClient', {
      generateSecret: false,
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [
          cognito.OAuthScope.OPENID,
          cognito.OAuthScope.EMAIL,
          cognito.OAuthScope.PROFILE
        ],
        callbackUrls: webOrigins.map(origin => `${origin}/auth/callback`),
        logoutUrls: webOrigins.map(origin => `${origin}/`)
      },
      supportedIdentityProviders: [
        cognito.UserPoolClientIdentityProvider.GOOGLE
      ],
      preventUserExistenceErrors: true,
      accessTokenValidity: cdk.Duration.minutes(60),
      idTokenValidity: cdk.Duration.minutes(60),
      refreshTokenValidity: cdk.Duration.days(30)
    });

    this.userPoolClient.node.addDependency(googleProvider);
    this.userPool = newUserPool;

    new cognito.CfnManagedLoginBranding(this, 'Branding', {
      userPoolId: newUserPool.userPoolId,
      clientId: this.userPoolClient.userPoolClientId,
      useCognitoProvidedValues: true
    });

    cdk.Tags.of(this).add('project', 'agreg');
    cdk.Tags.of(this).add('stage', stage);

    new cdk.CfnOutput(this, 'UserPoolId', { value: this.userPool.userPoolId });
    new cdk.CfnOutput(this, 'DomainURL', { value: domain.domainName });
    new cdk.CfnOutput(this, 'Issuer', {
      value: this.userPool.userPoolProviderName
    });
    new cdk.CfnOutput(this, 'ClientId', {
      value: this.userPoolClient.userPoolClientId
    });
  }
}
