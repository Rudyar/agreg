import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** A WebSub fixture, as the raw bytes the hub would send. */
export function fixture(name: string): Buffer {
  return readFileSync(
    join(import.meta.dirname, '../../../fixtures/websub', name)
  );
}
