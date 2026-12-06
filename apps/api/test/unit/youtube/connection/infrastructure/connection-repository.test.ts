import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../../../../src/common/infrastructure/dynamo';
import {
  markNeedsReconnect,
  saveConnection
} from '../../../../../src/youtube/connection/infrastructure/connection-repository';

const sentInput = (send: { mock: { calls: unknown[][] } }) =>
  (send.mock.calls[0]?.[0] as { input: Record<string, unknown> }).input;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('connection rows in the daily sync list (GSI2)', () => {
  it('connect puts the row in the list', async () => {
    const send = vi.spyOn(db, 'send').mockResolvedValue({} as never);

    await saveConnection('table', 'u1', {
      refreshTokenCiphertext: 'secret',
      channelId: 'UC1',
      channelTitle: 'Me'
    });

    const item = sentInput(send)['Item'] as Record<string, string>;
    expect(item['GSI2PK']).toBe('CONNECTED#youtube');
    expect(item['GSI2SK']).toBe(item['connectedAt']);
  });

  it('needs-reconnect takes the row out of the list', async () => {
    const send = vi.spyOn(db, 'send').mockResolvedValue({} as never);

    await markNeedsReconnect('table', 'u1');

    expect(sentInput(send)['UpdateExpression']).toMatch(
      /REMOVE .*GSI2PK, GSI2SK/
    );
  });
});
