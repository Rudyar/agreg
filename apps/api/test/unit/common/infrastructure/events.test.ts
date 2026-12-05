import { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { publishEvents } from '../../../../src/common/infrastructure/events';

vi.mock('../../../../src/common/async', async importOriginal => ({
  ...(await importOriginal<object>()),
  backoff: vi.fn(() => Promise.resolve())
}));

type Entry = { Detail?: string };
const event = (n: number) => ({
  source: 'agreg.test',
  detailType: 'Tested',
  detail: { n }
});
const sentDetails = (send: { mock: { calls: unknown[][] } }) =>
  send.mock.calls.map(([command]) =>
    (command as { input: { Entries: Entry[] } }).input.Entries.map(
      entry => (JSON.parse(entry.Detail ?? '{}') as { n: number }).n
    )
  );
const spySend = () => vi.spyOn(EventBridgeClient.prototype, 'send');

afterEach(() => {
  vi.restoreAllMocks();
});

describe('publishEvents', () => {
  it('sends 10 entries per call', async () => {
    const send = spySend().mockResolvedValue({ FailedEntryCount: 0 } as never);
    await publishEvents(
      'bus',
      Array.from({ length: 12 }, (_, n) => event(n))
    );
    expect(sentDetails(send)).toEqual([
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
      [10, 11]
    ]);
  });

  it('sends nothing for no events', async () => {
    const send = spySend();
    await publishEvents('bus', []);
    expect(send).not.toHaveBeenCalled();
  });

  it('sends again only the refused entries', async () => {
    const send = spySend()
      .mockResolvedValueOnce({
        FailedEntryCount: 1,
        Entries: [
          { EventId: 'a' },
          { ErrorCode: 'ThrottlingException' },
          { EventId: 'c' }
        ]
      } as never)
      .mockResolvedValue({ FailedEntryCount: 0 } as never);
    await publishEvents('bus', [event(0), event(1), event(2)]);
    expect(sentDetails(send)).toEqual([[0, 1, 2], [1]]);
  });

  it('gives up after 3 attempts', async () => {
    const send = spySend().mockResolvedValue({
      FailedEntryCount: 1,
      Entries: [{ ErrorCode: 'InternalFailure' }]
    } as never);
    await expect(publishEvents('bus', [event(0)])).rejects.toThrow(
      '1 events could not be published'
    );
    expect(send).toHaveBeenCalledTimes(3);
  });
});
