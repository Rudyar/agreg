import { describe, expect, it } from 'vitest';
import { longFormPlaylistId } from '../../../../src/youtube/domain/ids';

describe('longFormPlaylistId', () => {
  it('swaps the UC prefix for UULF', () => {
    expect(longFormPlaylistId('UCuAXFkgsw1L7xaCfnd5JJOw')).toBe(
      'UULFuAXFkgsw1L7xaCfnd5JJOw'
    );
  });
});
