import { z } from 'zod';
import { readEnv } from '../common/env';

export type LibraryConfig = {
  tableName: string;
  /** Where the Refresh button sends its message. */
  playlistsSyncQueueUrl: string;
};

const LibraryEnv = z.object({
  TABLE_NAME: z.string().min(1),
  PLAYLISTS_SYNC_QUEUE_URL: z.string().min(1)
});

let libraryConfig: LibraryConfig | undefined;

/** Read from the Lambda environment once per container. */
export function getLibraryConfig(): LibraryConfig {
  if (!libraryConfig) {
    const env = readEnv(LibraryEnv);
    libraryConfig = {
      tableName: env.TABLE_NAME,
      playlistsSyncQueueUrl: env.PLAYLISTS_SYNC_QUEUE_URL
    };
  }
  return libraryConfig;
}
