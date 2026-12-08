import { describe, expect, it } from 'vitest';
import { itemIdOf } from '../../../../src/progress/domain/item-id';

describe('itemIdOf', () => {
  it('accepts a YouTube video id', () => {
    expect(itemIdOf('youtube', 'dQw4w9WgXcQ')).toBe('youtube#dQw4w9WgXcQ');
  });

  it('rejects other sources and malformed ids', () => {
    expect(itemIdOf('vimeo', 'dQw4w9WgXcQ')).toBeNull();
    expect(itemIdOf('youtube', 'short')).toBeNull();
    expect(itemIdOf('youtube', 'dQw4w9WgXc#')).toBeNull();
    expect(itemIdOf('youtube', undefined)).toBeNull();
  });
});
