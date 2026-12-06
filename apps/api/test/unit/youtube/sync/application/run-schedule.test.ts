import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runSchedule } from '../../../../../src/youtube/sync/application/run-schedule';
import { publishEvents } from '../../../../../src/common/infrastructure/events';
import { listConnectedUsers } from '../../../../../src/youtube/sync/infrastructure/connected-users-repository';
import {
  releaseSyncRun,
  startSyncRun
} from '../../../../../src/youtube/sync/infrastructure/sync-run-repository';

vi.mock('../../../../../src/common/infrastructure/events', () => ({
  publishEvents: vi.fn()
}));
vi.mock(
  '../../../../../src/youtube/sync/infrastructure/connected-users-repository',
  () => ({ listConnectedUsers: vi.fn() })
);
vi.mock(
  '../../../../../src/youtube/sync/infrastructure/sync-run-repository',
  () => ({ startSyncRun: vi.fn(), releaseSyncRun: vi.fn() })
);

const config = { tableName: 'table', eventBusName: 'bus' };
const published = () =>
  vi
    .mocked(publishEvents)
    .mock.calls.map(([, events]) =>
      events.map(event => (event.detail as { userId: string }).userId)
    );

beforeEach(() => {
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.mocked(publishEvents).mockResolvedValue();
  vi.mocked(releaseSyncRun).mockResolvedValue();
});

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe('runSchedule', () => {
  it('publishes UserSyncDue for each user whose lock was taken', async () => {
    vi.mocked(listConnectedUsers).mockResolvedValue(['a', 'b', 'c']);
    vi.mocked(startSyncRun).mockImplementation((_, userId) =>
      Promise.resolve(userId !== 'b')
    );

    const result = await runSchedule(config);

    expect(result).toEqual({
      connected: 3,
      syncsQueued: 2,
      skippedRunning: 1,
      failed: 0
    });
    expect(published()).toEqual([['a', 'c']]);
    expect(vi.mocked(publishEvents).mock.calls[0]?.[1][0]).toEqual({
      source: 'agreg.job',
      detailType: 'UserSyncDue',
      detail: { userId: 'a' }
    });
    expect(vi.mocked(publishEvents).mock.calls[0]?.[0]).toBe('bus');
  });

  it('publishes nothing when nobody is connected', async () => {
    vi.mocked(listConnectedUsers).mockResolvedValue([]);

    const result = await runSchedule(config);

    expect(result.connected).toBe(0);
    expect(publishEvents).not.toHaveBeenCalled();
  });

  it('publishes in groups of 10', async () => {
    const users = Array.from({ length: 12 }, (_, n) => `u${n}`);
    vi.mocked(listConnectedUsers).mockResolvedValue(users);
    vi.mocked(startSyncRun).mockResolvedValue(true);

    await runSchedule(config);

    expect(published().map(group => group.length)).toEqual([10, 2]);
  });

  it('gives the locks back and throws when publishing fails', async () => {
    vi.mocked(listConnectedUsers).mockResolvedValue(['a', 'b']);
    vi.mocked(startSyncRun).mockResolvedValue(true);
    vi.mocked(publishEvents).mockRejectedValue(new Error('down'));

    await expect(runSchedule(config)).rejects.toThrow('2 users');
    expect(vi.mocked(releaseSyncRun).mock.calls.map(([, id]) => id)).toEqual([
      'a',
      'b'
    ]);
  });

  it('queues the others, then throws, when one lock fails', async () => {
    vi.mocked(listConnectedUsers).mockResolvedValue(['a', 'b']);
    vi.mocked(startSyncRun).mockImplementation((_, userId) =>
      userId === 'a'
        ? Promise.reject(new Error('throttled'))
        : Promise.resolve(true)
    );

    await expect(runSchedule(config)).rejects.toThrow('1 users');
    expect(published()).toEqual([['b']]);
  });
});
