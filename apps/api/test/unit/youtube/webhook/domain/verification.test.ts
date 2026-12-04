import { describe, expect, it } from 'vitest';
import {
  answerVerification,
  channelOfTopic
} from '../../../../../src/youtube/webhook/domain/verification';

const channelId = 'UCabcdefghijklmnopqrstuv';
const topic = `https://www.youtube.com/xml/feeds/videos.xml?channel_id=${channelId}`;

describe('answerVerification', () => {
  it('accepts a subscribe and echoes the challenge', () => {
    expect(
      answerVerification({
        'hub.mode': 'subscribe',
        'hub.topic': topic,
        'hub.challenge': 'hello-123',
        'hub.lease_seconds': '432000'
      })
    ).toEqual({
      kind: 'accept',
      mode: 'subscribe',
      channelId,
      challenge: 'hello-123',
      leaseSeconds: 432000
    });
  });

  it('accepts an unsubscribe, which has no lease', () => {
    expect(
      answerVerification({
        'hub.mode': 'unsubscribe',
        'hub.topic': topic,
        'hub.challenge': 'abc'
      })
    ).toEqual({
      kind: 'accept',
      mode: 'unsubscribe',
      channelId,
      challenge: 'abc'
    });
  });

  it('recognises a denial', () => {
    expect(
      answerVerification({
        'hub.mode': 'denied',
        'hub.topic': topic,
        'hub.reason': 'nope'
      })
    ).toEqual({ kind: 'denied', channelId, reason: 'nope' });
  });

  it.each([
    { 'hub.topic': topic, 'hub.challenge': 'x' },
    { 'hub.mode': 'publish', 'hub.topic': topic, 'hub.challenge': 'x' },
    { 'hub.mode': 'subscribe', 'hub.topic': topic },
    {
      'hub.mode': 'subscribe',
      'hub.topic': topic,
      'hub.challenge': 'x'.repeat(513)
    },
    {
      'hub.mode': 'subscribe',
      'hub.topic': 'https://example.com/feed',
      'hub.challenge': 'x'
    }
  ])('refuses %o', query => {
    expect(answerVerification(query)).toEqual({ kind: 'refuse' });
  });
});

describe('channelOfTopic', () => {
  it('reads the channel of a YouTube feed URL', () => {
    expect(channelOfTopic(topic)).toBe(channelId);
  });

  it.each([
    undefined,
    'not a url',
    `https://evil.example/xml/feeds/videos.xml?channel_id=${channelId}`,
    `https://www.youtube.com/other?channel_id=${channelId}`,
    'https://www.youtube.com/xml/feeds/videos.xml?channel_id=UCshort',
    'https://www.youtube.com/xml/feeds/videos.xml?playlist_id=PL123'
  ])('returns nothing for %s', value => {
    expect(channelOfTopic(value)).toBeUndefined();
  });
});
