import { describe, expect, it } from 'vitest';
import {
  SHORTS_MAX_SECONDS,
  belongsInFeed
} from '../../../../../src/youtube/videos/domain/feed-video';

const video = (durationSeconds: number, liveBroadcastContent = 'none') => ({
  durationSeconds,
  liveBroadcastContent
});

describe('belongsInFeed', () => {
  it('keeps a video longer than a Short', () => {
    expect(belongsInFeed(video(SHORTS_MAX_SECONDS + 1))).toBe(true);
  });

  it('drops a video of 3 minutes or less as a Short', () => {
    expect(belongsInFeed(video(SHORTS_MAX_SECONDS))).toBe(false);
    expect(belongsInFeed(video(45))).toBe(false);
  });

  it('drops a video whose duration could not be read', () => {
    expect(belongsInFeed(video(0))).toBe(false);
  });

  it('drops live and upcoming videos', () => {
    expect(belongsInFeed(video(3600, 'live'))).toBe(false);
    expect(belongsInFeed(video(0, 'upcoming'))).toBe(false);
  });
});
