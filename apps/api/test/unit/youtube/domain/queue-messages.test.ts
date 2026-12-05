import { describe, expect, it } from 'vitest';
import {
  parseHubJobMessage,
  parseUserSyncMessage,
  parseVideoDetailsMessage,
  toVideoDetailsMessages
} from '../../../../src/youtube/domain/queue-messages';

describe('parseUserSyncMessage', () => {
  it('reads a valid message', () => {
    expect(parseUserSyncMessage('{"userId":"u1"}')).toEqual({ userId: 'u1' });
  });

  it('drops unknown fields', () => {
    expect(parseUserSyncMessage('{"userId":"u1","extra":1}')).toEqual({
      userId: 'u1'
    });
  });

  it.each(['{}', '{"userId":""}', '{"userId":3}', 'null', '[]', 'not json'])(
    'rejects %s',
    body => {
      expect(() => parseUserSyncMessage(body)).toThrow();
    }
  );
});

describe('parseVideoDetailsMessage', () => {
  it('reads a valid message', () => {
    expect(
      parseVideoDetailsMessage(
        '{"source":"youtube","itemIds":["a","b"],"backfillUserId":"u1"}'
      )
    ).toEqual({ source: 'youtube', itemIds: ['a', 'b'], backfillUserId: 'u1' });
  });

  it('accepts a message without backfill', () => {
    expect(
      parseVideoDetailsMessage('{"source":"youtube","itemIds":["a"]}')
    ).toEqual({ source: 'youtube', itemIds: ['a'] });
  });

  const tooMany = JSON.stringify({
    source: 'youtube',
    itemIds: Array.from({ length: 51 }, (_, i) => `v${i}`)
  });

  it.each([
    '{"source":"spotify","itemIds":["a"]}',
    '{"source":"youtube","itemIds":[]}',
    '{"source":"youtube","itemIds":[""]}',
    '{"source":"youtube","itemIds":"a"}',
    '{"source":"youtube","itemIds":["a"],"backfillUserId":""}',
    tooMany,
    'null'
  ])('rejects %s', body => {
    expect(() => parseVideoDetailsMessage(body)).toThrow();
  });
});

describe('toVideoDetailsMessages', () => {
  const ids = (count: number) =>
    Array.from({ length: count }, (_, i) => `v${i}`);

  it('splits ids into messages of at most 50', () => {
    const messages = toVideoDetailsMessages(ids(120));
    expect(messages.map(m => m.itemIds.length)).toEqual([50, 50, 20]);
    expect(messages[0]).not.toHaveProperty('backfillUserId');
  });

  it('carries the backfill user on every message', () => {
    const messages = toVideoDetailsMessages(ids(60), 'u1');
    expect(messages.every(m => m.backfillUserId === 'u1')).toBe(true);
  });

  it('sends nothing for no ids', () => {
    expect(toVideoDetailsMessages([])).toEqual([]);
  });
});

describe('parseHubJobMessage', () => {
  const channelId = 'UCabcdefghijklmnopqrstuv';

  it.each(['followed', 'unfollowed', 'repair'])(
    'reads a %s message',
    change => {
      expect(parseHubJobMessage(JSON.stringify({ channelId, change }))).toEqual(
        {
          channelId,
          change
        }
      );
    }
  );

  it.each([
    '{}',
    JSON.stringify({ channelId, change: 'other' }),
    JSON.stringify({ channelId: 'not-a-channel', change: 'followed' }),
    'not json'
  ])('rejects %s', body => {
    expect(() => parseHubJobMessage(body)).toThrow();
  });
});
