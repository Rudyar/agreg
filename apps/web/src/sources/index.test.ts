import { describe, expect, it } from 'vitest';
import { parseId, sourceOf } from './index';

describe('parseId', () => {
  it('splits source and external id', () => {
    expect(parseId('youtube#abc123')).toEqual({
      source: 'youtube',
      externalId: 'abc123'
    });
  });

  it('rejects unknown sources and malformed ids', () => {
    expect(parseId('vimeo#abc')).toBeNull();
    expect(parseId('youtube#')).toBeNull();
    expect(parseId('abc')).toBeNull();
    expect(parseId('#abc')).toBeNull();
  });
});

describe('urls', () => {
  it('builds YouTube links', () => {
    const youtube = sourceOf('youtube');
    expect(youtube.itemUrl('abc')).toBe('https://www.youtube.com/watch?v=abc');
    expect(youtube.embedUrl('abc')).toMatch(
      /^https:\/\/www\.youtube-nocookie\.com\/embed\/abc\?/
    );
  });
});
