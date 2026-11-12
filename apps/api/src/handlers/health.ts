import type { Context, Handler } from 'aws-lambda';

type HealthCheckEvent = { name?: string };
let invocations = 0;
const initAt = new Date().toISOString();

export const handler: Handler<HealthCheckEvent> = async (
  event,
  context: Context
) => {
  invocations += 1;
  console.log({ msg: 'Health invoked', name: event.name, invocations });

  return {
    env: process.env['STAGE'],
    requestId: context.awsRequestId,
    initAt,
    invocations,
    remainingMs: context.getRemainingTimeInMillis()
  };
};
