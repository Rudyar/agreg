import { describe, expect, it } from 'vitest';
import { pageOf } from '../../../../src/library/domain/cursor';

const ids = ['a', 'b', 'c', 'd', 'e'];

describe('pageOf', () => {
  it('reads the first page and points to the next', () => {
    expect(pageOf(ids, undefined, 2)).toEqual({
      ids: ['a', 'b'],
      nextCursor: '2'
    });
  });

  it('continues from the cursor and ends with null', () => {
    expect(pageOf(ids, '4', 2)).toEqual({ ids: ['e'], nextCursor: null });
  });

  it('gives an empty last page past the end', () => {
    expect(pageOf(ids, '10', 2)).toEqual({ ids: [], nextCursor: null });
  });

  it('rejects anything but a short offset', () => {
    for (const cursor of ['', '-1', '1.5', 'abc', '123456']) {
      expect(pageOf(ids, cursor, 2)).toBeNull();
    }
  });
});
