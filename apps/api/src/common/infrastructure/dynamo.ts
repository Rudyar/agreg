// One DynamoDB client for the whole Lambda, plus the two batch calls that
// need the same care: DynamoDB may process only part of a batch when it is
// busy, and returns the rest to send again.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  BatchGetCommand,
  BatchWriteCommand,
  DynamoDBDocumentClient
} from '@aws-sdk/lib-dynamodb';
import { backoff, chunk } from '../async';

export const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  // Optional fields left undefined are simply not written.
  marshallOptions: { removeUndefinedValues: true }
});

export type Key = { PK: string; SK: string };
export type Row = Record<string, unknown>;
export type WriteRequest =
  { PutRequest: { Item: Row } } | { DeleteRequest: { Key: Key } };

/** DynamoDB limits: 25 writes or 100 reads per batch call. */
const BATCH_WRITE_SIZE = 25;
const BATCH_GET_SIZE = 100;
const MAX_ATTEMPTS = 5;

/** Any number of puts and deletes, 25 per call, unprocessed ones retried. */
export async function batchWrite(
  tableName: string,
  requests: WriteRequest[]
): Promise<void> {
  for (const group of chunk(requests, BATCH_WRITE_SIZE)) {
    let pending = group;
    for (let attempt = 1; pending.length > 0; attempt++) {
      if (attempt > MAX_ATTEMPTS) {
        throw new Error(`${pending.length} writes left unprocessed`);
      }
      if (attempt > 1) await backoff(attempt);
      const result = await db.send(
        new BatchWriteCommand({ RequestItems: { [tableName]: pending } })
      );
      pending = (result.UnprocessedItems?.[tableName] ?? []) as WriteRequest[];
    }
  }
}

/**
 * Any number of rows by key, 100 per call. Missing rows are skipped, and
 * each row comes back once even if its key was asked twice (BatchGetItem
 * rejects a call that holds the same key twice).
 */
export async function batchGet(tableName: string, keys: Key[]): Promise<Row[]> {
  const unique = [
    ...new Map(keys.map(key => [`${key.PK}|${key.SK}`, key])).values()
  ];
  const rows: Row[] = [];
  for (const group of chunk(unique, BATCH_GET_SIZE)) {
    let pending: Row[] = group;
    for (let attempt = 1; pending.length > 0; attempt++) {
      if (attempt > MAX_ATTEMPTS) {
        throw new Error(`${pending.length} reads left unprocessed`);
      }
      if (attempt > 1) await backoff(attempt);
      const result = await db.send(
        new BatchGetCommand({
          RequestItems: { [tableName]: { Keys: pending } }
        })
      );
      rows.push(...(result.Responses?.[tableName] ?? []));
      pending = result.UnprocessedKeys?.[tableName]?.Keys ?? [];
    }
  }
  return rows;
}

/** The string at `key`, or undefined. Rows come back untyped. */
export function optionalString(row: Row, key: string): string | undefined {
  const value = row[key];
  return typeof value === 'string' ? value : undefined;
}
