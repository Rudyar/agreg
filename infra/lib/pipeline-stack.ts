import type { Construct } from 'constructs';
import * as cdk from 'aws-cdk-lib';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as codepipeline from 'aws-cdk-lib/aws-codepipeline';
import * as codepipeline_actions from 'aws-cdk-lib/aws-codepipeline-actions';
import * as codebuild from 'aws-cdk-lib/aws-codebuild';
import { createLogGroup } from './shared/logs';

export type PipelineStackProps = {
  stage: 'dev' | 'prod';
} & cdk.StackProps;

// Deploys every `*-<stage>` stack on each push to main.
// This stack is not suffixed by stage, so the pipeline never redeploys itself:
// Deploy it by hand when it changes.
export class PipelineStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: PipelineStackProps) {
    super(scope, id, props);

    const { stage } = props;
    const logGroups = createLogGroup(this, {
      fnName: `pipeline-${stage}-agreg`,
      stage
    });

    // Source: the main branch of GitHub, through the CodeConnections link.
    const sourceArtifact = new codepipeline.Artifact('Source');
    const sourceAction =
      new codepipeline_actions.CodeStarConnectionsSourceAction({
        actionName: 'GitHub_Source',
        owner: 'Rudyar',
        repo: 'agreg',
        branch: 'main',
        connectionArn: ssm.StringParameter.valueForStringParameter(
          this,
          '/agreg/pipeline/github-connection-arn'
        ),
        output: sourceArtifact
      });

    const fromSsm = (name: string) => ({
      type: codebuild.BuildEnvironmentVariableType.PARAMETER_STORE,
      value: `/agreg/${stage}/${name}`
    });
    // Build: install, build the web app (WebStack uploads apps/web/dist), deploy.
    const buildProject = new codebuild.PipelineProject(this, 'BuildProject', {
      projectName: `build-${stage}-agreg`,
      environment: {
        buildImage: codebuild.LinuxArmBuildImage.AMAZON_LINUX_2023_STANDARD_3_0,
        computeType: codebuild.ComputeType.SMALL
      },
      timeout: cdk.Duration.minutes(30),
      logging: {
        cloudWatch: {
          logGroup: logGroups,
          prefix: 'build'
        }
      },
      environmentVariables: {
        STAGE: { value: stage },
        GOOGLE_CLIENT_ID: fromSsm('config/google-client-id'),
        ALERT_EMAIL: fromSsm('config/alert-email'),
        WEB_ORIGIN: fromSsm('config/web-origin'),
        VITE_COGNITO_AUTHORITY: fromSsm('web/cognito-authority'),
        VITE_COGNITO_CLIENT_ID: fromSsm('web/cognito-client-id'),
        VITE_COGNITO_DOMAIN: fromSsm('web/cognito-domain')
      },
      buildSpec: codebuild.BuildSpec.fromObject({
        version: '0.2',
        phases: {
          install: {
            'runtime-versions': { nodejs: 24 },
            commands: ['npm ci']
          },
          build: {
            commands: [
              'npm run build -w @agreg/web',
              `cd infra && npx cdk deploy "*-${stage}" -c stage=${stage} --require-approval never`
            ]
          }
        }
      })
    });

    buildProject.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['sts:AssumeRole'],
        resources: [
          `arn:aws:iam::${this.account}:role/cdk-hnb659fds-*-role-${this.account}-${this.region}`
        ]
      })
    );

    // bin/agreg.ts reads the Google client secret at synth time.
    buildProject.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['ssm:GetParameter'],
        resources: [
          this.formatArn({
            service: 'ssm',
            resource: 'parameter',
            resourceName: `agreg/${stage}/google/client-secret`
          })
        ]
      })
    );

    new codepipeline.Pipeline(this, 'Pipeline', {
      pipelineName: `agreg-${stage}`,
      pipelineType: codepipeline.PipelineType.V2,
      // Two quick merges deploy one after the other instead of replacing each other.
      executionMode: codepipeline.ExecutionMode.QUEUED,
      stages: [
        { stageName: 'Source', actions: [sourceAction] },
        {
          stageName: 'Deploy',
          actions: [
            new codepipeline_actions.CodeBuildAction({
              actionName: 'CdkDeploy',
              project: buildProject,
              input: sourceArtifact
            })
          ]
        }
      ],
      // Docs-only merges don't deploy.
      triggers: [
        {
          providerType: codepipeline.ProviderType.CODE_STAR_SOURCE_CONNECTION,
          gitConfiguration: {
            sourceAction,
            pushFilter: [
              { branchesIncludes: ['main'], filePathsExcludes: ['**/*.md'] }
            ]
          }
        }
      ]
    });
  }
}
