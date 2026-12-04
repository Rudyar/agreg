import { describe, expect, it } from 'vitest';
import { parsePushFeed } from '../../../../../src/youtube/webhook/domain/push-feed';
import { fixture } from '../fixtures';

const entry = (videoId: string) =>
  `<entry><yt:videoId>${videoId}</yt:videoId></entry>`;

describe('parsePushFeed', () => {
  it('reads the video of a new upload or a title edit', () => {
    expect(parsePushFeed(fixture('new-video.xml').toString('utf8'))).toEqual({
      videoIds: ['dQw4w9WgXcQ'],
      deletedVideoIds: []
    });
  });

  it('reads a tombstone as a deleted video, not a new one', () => {
    expect(
      parsePushFeed(fixture('deleted-video.xml').toString('utf8'))
    ).toEqual({ videoIds: [], deletedVideoIds: ['dQw4w9WgXcQ'] });
  });

  it('reads every entry, each id once', () => {
    const xml = `<feed>${entry('aaaaaaaaaaa')}${entry('bbbbbbbbbbb')}${entry('aaaaaaaaaaa')}</feed>`;
    expect(parsePushFeed(xml).videoIds).toEqual(['aaaaaaaaaaa', 'bbbbbbbbbbb']);
  });

  it('drops ids that do not have a YouTube shape', () => {
    const xml = `<feed>${entry('short')}${entry('has spaces!')}${entry('ccccccccccc')}</feed>`;
    expect(parsePushFeed(xml).videoIds).toEqual(['ccccccccccc']);
  });

  it.each(['', 'not xml at all', '<feed><entry></entry></feed>'])(
    'finds nothing in %j',
    xml => {
      expect(parsePushFeed(xml)).toEqual({ videoIds: [], deletedVideoIds: [] });
    }
  );
});
