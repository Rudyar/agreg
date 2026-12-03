import { describe, expect, it } from 'vitest';
import { toItem } from '../../../../../src/youtube/videos/domain/video-to-item';

describe('toItem', () => {
  it('prefixes ids with the source and normalises the date', () => {
    expect(
      toItem({
        id: 'v1',
        title: 'Title',
        channelId: 'UC1',
        channelTitle: 'Channel',
        publishedAt: '2026-12-01T10:00:00Z',
        durationSeconds: 61,
        liveBroadcastContent: 'none'
      })
    ).toEqual({
      itemId: 'youtube#v1',
      source: 'youtube',
      creatorId: 'youtube#UC1',
      creatorTitle: 'Channel',
      title: 'Title',
      publishedAt: '2026-12-01T10:00:00.000Z',
      durationSeconds: 61
    });
  });
});
