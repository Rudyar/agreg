// The feed cursor: the DynamoDB key of the last row of a page, sent to the
// browser as base64url and checked on the way back.
import { z } from 'zod';

export type FeedKey = { PK: string; SK: string };

const MAX_CURSOR_LENGTH = 512;

/** A cursor is the DynamoDB key of the last row: exactly PK and SK. */
const Cursor = z.strictObject({ PK: z.string(), SK: z.string() });

export function encodeCursor(key: FeedKey): string {
  return Buffer.from(JSON.stringify(key)).toString('base64url');
}

/**
 * The key, or undefined if the cursor is malformed or points outside the
 * expected partition and sort key prefix (another user's rows).
 */
export function decodeCursor(
  value: string,
  expected: { PK: string; skPrefix: string }
): FeedKey | undefined {
  if (value.length > MAX_CURSOR_LENGTH) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    return undefined;
  }
  const result = Cursor.safeParse(parsed);
  if (!result.success) return undefined;
  // Never let a cursor read another user's rows.
  const { PK, SK } = result.data;
  if (PK !== expected.PK || !SK.startsWith(expected.skPrefix)) return undefined;
  return { PK, SK };
}
