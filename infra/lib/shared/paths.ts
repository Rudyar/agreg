import * as path from 'path';

const apiSrc = path.join(import.meta.dirname, '../../../apps/api/src');
const webRoot = path.join(import.meta.dirname, '../../../apps/web');

export function apiEntry(file: string): string {
  return path.join(apiSrc, file);
}

/** A path inside apps/web, e.g. webEntry('dist') for the built site. */
export function webEntry(file: string): string {
  return path.join(webRoot, file);
}
