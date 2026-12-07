import * as cdk from 'aws-cdk-lib';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as logs from 'aws-cdk-lib/aws-logs';
import type * as sqs from 'aws-cdk-lib/aws-sqs';
import type { Construct } from 'constructs';

export type EventRulesProps = {
  stage: 'dev' | 'prod';
  eventBus: events.IEventBus;
  hubJobsQueue: sqs.IQueue;
  userSyncQueue: sqs.IQueue;
  playlistsSyncQueue: sqs.IQueue;
};

export function createEventRules(scope: Construct, props: EventRulesProps) {
  const { stage, eventBus, hubJobsQueue, userSyncQueue } = props;

  new events.Rule(scope, 'CreatorFollowersChangedRule', {
    ruleName: `creator-followers-changed-${stage}-agreg`,
    eventBus,
    eventPattern: {
      source: ['agreg.youtube'],
      detailType: ['CreatorFollowersChanged']
    },
    targets: [
      new targets.SqsQueue(hubJobsQueue, {
        message: events.RuleTargetInput.fromEventPath('$.detail')
      })
    ]
  });

  new events.Rule(scope, 'UserSyncDueRule', {
    ruleName: `user-sync-due-${stage}-agreg`,
    eventBus,
    eventPattern: {
      source: ['agreg.job'],
      detailType: ['UserSyncDue']
    },
    targets: [
      new targets.SqsQueue(userSyncQueue, {
        message: events.RuleTargetInput.fromEventPath('$.detail')
      }),
      new targets.SqsQueue(props.playlistsSyncQueue, {
        message: events.RuleTargetInput.fromEventPath('$.detail')
      })
    ]
  });

  if (stage === 'dev') {
    const busLogs = new logs.LogGroup(scope, 'EventBusLogs', {
      logGroupName: `/aws/events/agreg-${stage}`,
      retention: logs.RetentionDays.ONE_DAY,
      removalPolicy: cdk.RemovalPolicy.DESTROY
    });
    new events.Rule(scope, 'LogAllEventsRule', {
      ruleName: `log-all-events-${stage}-agreg`,
      eventBus,
      eventPattern: {
        source: events.Match.prefix('agreg')
      },
      targets: [new targets.CloudWatchLogGroup(busLogs)]
    });
  }
}
