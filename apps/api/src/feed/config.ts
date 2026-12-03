import { z } from 'zod';
import { readEnv } from '../common/env';

export type FeedConfig = { tableName: string };

const FeedEnv = z.object({ TABLE_NAME: z.string().min(1) });

let feedConfig: FeedConfig | undefined;

/** Read from the Lambda environment once per container. */
export function getFeedConfig(): FeedConfig {
  feedConfig ??= { tableName: readEnv(FeedEnv).TABLE_NAME };
  return feedConfig;
}
