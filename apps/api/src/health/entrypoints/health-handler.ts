import type { Context, Handler } from 'aws-lambda';

type HealthCheckEvent = { name?: string };
let invocations = 0;
const initAt = new Date().toISOString();

// Nothing to await: return a resolved promise rather than an async function.
export const handler: Handler<HealthCheckEvent> = (event, context: Context) => {
  invocations += 1;
  console.log({ msg: 'Health invoked', name: event.name, invocations });

  return Promise.resolve({
    env: process.env['STAGE'],
    requestId: context.awsRequestId,
    initAt,
    invocations,
    remainingMs: context.getRemainingTimeInMillis()
  });
};
