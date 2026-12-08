import { z } from 'zod';
import { readEnv } from '../common/env';

export type ProgressConfig = { tableName: string };

const ProgressEnv = z.object({ TABLE_NAME: z.string().min(1) });

let progressConfig: ProgressConfig | undefined;

/** Read from the Lambda environment once per container. */
export function getProgressConfig(): ProgressConfig {
  progressConfig ??= { tableName: readEnv(ProgressEnv).TABLE_NAME };
  return progressConfig;
}
