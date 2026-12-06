import * as path from 'path';

const apiSrc = path.join(import.meta.dirname, '../../../apps/api/src');

export function apiEntry(file: string): string {
  return path.join(apiSrc, file);
}
