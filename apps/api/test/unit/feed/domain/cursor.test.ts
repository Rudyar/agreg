import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor } from '../../../../src/feed/domain/cursor';

const expected = { PK: 'USER#u1', skPrefix: 'FEED#' };
const key = { PK: 'USER#u1', SK: 'FEED#2026-12-01T10:00:00Z#youtube:v1' };

describe('feed cursor', () => {
  it('round-trips a key', () => {
    expect(decodeCursor(encodeCursor(key), expected)).toEqual(key);
  });

  it("rejects another user's key", () => {
    const other = encodeCursor({ ...key, PK: 'USER#u2' });
    expect(decodeCursor(other, expected)).toBeUndefined();
  });

  it('rejects a key outside the feed rows', () => {
    const follow = encodeCursor({ PK: 'USER#u1', SK: 'FOLLOW#youtube#c1' });
    expect(decodeCursor(follow, expected)).toBeUndefined();
  });

  it('rejects extra fields, garbage and oversized cursors', () => {
    const extra = Buffer.from(JSON.stringify({ ...key, x: 1 })).toString(
      'base64url'
    );
    expect(decodeCursor(extra, expected)).toBeUndefined();
    expect(decodeCursor('not-base64-json', expected)).toBeUndefined();
    expect(decodeCursor('a'.repeat(600), expected)).toBeUndefined();
  });
});
