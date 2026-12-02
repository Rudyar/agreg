import { describe, expect, it } from 'vitest';
import { diffFollows } from './sync.service';

const subs = (...ids: string[]) => ids.map(channelId => ({ channelId }));

describe('diffFollows', () => {
  it('finds stored follows that are no longer subscribed', () => {
    expect(diffFollows(['a', 'b', 'c'], subs('a', 'c', 'd'))).toEqual({
      gone: ['b']
    });
  });

  it('removes everything when the user follows nothing (disconnected)', () => {
    expect(diffFollows(['a', 'b'], [])).toEqual({ gone: ['a', 'b'] });
  });

  it('removes nothing on a first sync', () => {
    expect(diffFollows([], subs('a', 'b'))).toEqual({ gone: [] });
  });
});
