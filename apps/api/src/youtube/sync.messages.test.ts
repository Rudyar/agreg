import { describe, expect, it } from 'vitest';
import { parseUserSyncMessage } from './sync.messages';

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
