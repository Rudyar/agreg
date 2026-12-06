// EventBridge Scheduler only, once a day. A thrown error fails the
// invocation: Lambda retries it twice, and the Errors alarm emails.
import { getScheduleConfig } from '../../config';
import { runSchedule } from '../application/run-schedule';

export const handler = async (): Promise<void> => {
  await runSchedule(getScheduleConfig());
};
