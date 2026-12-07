import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getItems,
  saveItem
} from '../../../../../src/feed/infrastructure/items-repository';
import {
  deleteCollections,
  listCollections,
  putCollections
} from '../../../../../src/library/infrastructure/collections-repository';
import { finishLibrarySync } from '../../../../../src/library/infrastructure/library-sync-repository';
import { getAccessToken } from '../../../../../src/youtube/connection/application/access-token';
import { getConnection } from '../../../../../src/youtube/connection/infrastructure/connection-repository';
import { ReconnectRequiredError } from '../../../../../src/youtube/domain/errors';
import { GoogleApiError } from '../../../../../src/youtube/infrastructure/google-http';
import {
  listMyPlaylists,
  listPlaylistEntries,
  listVideosAsUser
} from '../../../../../src/youtube/infrastructure/youtube-data-api';
import { runPlaylistsSync } from '../../../../../src/youtube/playlists/application/run-playlists-sync';

vi.mock('../../../../../src/feed/infrastructure/items-repository', () => ({
  getItems: vi.fn(),
  saveItem: vi.fn()
}));
vi.mock(
  '../../../../../src/library/infrastructure/collections-repository',
  () => ({
    listCollections: vi.fn(),
    putCollections: vi.fn(),
    deleteCollections: vi.fn()
  })
);
vi.mock(
  '../../../../../src/library/infrastructure/library-sync-repository',
  () => ({
    markLibrarySyncRunning: vi.fn(),
    finishLibrarySync: vi.fn()
  })
);
vi.mock(
  '../../../../../src/youtube/connection/application/access-token',
  () => ({ getAccessToken: vi.fn() })
);
vi.mock(
  '../../../../../src/youtube/connection/infrastructure/connection-repository',
  () => ({ getConnection: vi.fn() })
);
vi.mock('../../../../../src/youtube/infrastructure/youtube-data-api', () => ({
  listMyPlaylists: vi.fn(),
  listPlaylistEntries: vi.fn(),
  listVideosAsUser: vi.fn()
}));

const config = {
  tableName: 'table',
  clientId: 'id',
  clientSecretParam: '/secret',
  tokenKeyParam: '/key'
};

const video = (id: string) => ({
  id,
  title: id,
  channelId: 'UC1',
  channelTitle: 'Channel',
  publishedAt: '2026-12-01T10:00:00Z',
  durationSeconds: 40,
  liveBroadcastContent: 'none'
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.mocked(getConnection).mockResolvedValue({
    status: 'connected',
    refreshTokenCiphertext: 'x',
    channelId: 'UC0',
    channelTitle: 'Me',
    connectedAt: '2026-12-01T00:00:00Z'
  });
  vi.mocked(getAccessToken).mockResolvedValue('token');
  vi.mocked(listMyPlaylists).mockResolvedValue({
    items: [{ id: 'PL1', title: 'Learn', privacy: 'private' }],
    nextPageToken: null
  });
  vi.mocked(listPlaylistEntries).mockResolvedValue({
    videoIds: ['known', 'short', 'gone'],
    hidden: 1,
    nextPageToken: null
  });
  vi.mocked(getItems).mockResolvedValue(
    new Map([['youtube#known', {} as never]])
  );
  vi.mocked(listVideosAsUser).mockResolvedValue([video('short')]);
  vi.mocked(listCollections).mockResolvedValue([
    { collectionId: 'youtube#PL1' } as never,
    { collectionId: 'youtube#OLD' } as never
  ]);
});

describe('runPlaylistsSync', () => {
  it('saves new videos, Shorts included, and rewrites the collections', async () => {
    await runPlaylistsSync(config, 'u1');

    expect(listVideosAsUser).toHaveBeenCalledWith('token', ['short', 'gone']);
    expect(saveItem).toHaveBeenCalledTimes(1);
    expect(saveItem).toHaveBeenCalledWith(
      'table',
      expect.objectContaining({ itemId: 'youtube#short', durationSeconds: 40 })
    );
    expect(putCollections).toHaveBeenCalledWith('table', 'u1', [
      expect.objectContaining({
        collectionId: 'youtube#PL1',
        itemIds: ['youtube#known', 'youtube#short'],
        unavailableCount: 2
      })
    ]);
    expect(deleteCollections).toHaveBeenCalledWith('table', 'u1', [
      'youtube#OLD'
    ]);
    expect(finishLibrarySync).toHaveBeenCalledWith('table', 'u1');
  });

  it('changes nothing when the user is not connected', async () => {
    vi.mocked(getConnection).mockResolvedValue(null);
    await runPlaylistsSync(config, 'u1');
    expect(putCollections).not.toHaveBeenCalled();
    expect(deleteCollections).not.toHaveBeenCalled();
    expect(finishLibrarySync).toHaveBeenCalledWith('table', 'u1');
  });

  it('ends as failed on revoked access, without writing', async () => {
    vi.mocked(getAccessToken).mockRejectedValue(new ReconnectRequiredError());
    await runPlaylistsSync(config, 'u1');
    expect(putCollections).not.toHaveBeenCalled();
    expect(finishLibrarySync).toHaveBeenCalledWith('table', 'u1', 'reconnect');
  });

  it('ends as failed on quota', async () => {
    vi.mocked(listMyPlaylists).mockRejectedValue(
      new GoogleApiError(403, 'quotaExceeded')
    );
    await runPlaylistsSync(config, 'u1');
    expect(finishLibrarySync).toHaveBeenCalledWith('table', 'u1', 'quota');
  });

  it('throws other errors so SQS retries', async () => {
    vi.mocked(listMyPlaylists).mockRejectedValue(
      new GoogleApiError(503, 'backendError')
    );
    await expect(runPlaylistsSync(config, 'u1')).rejects.toThrow();
    expect(finishLibrarySync).not.toHaveBeenCalled();
  });

  it('leaves out a playlist deleted while being read', async () => {
    vi.mocked(listPlaylistEntries).mockResolvedValue(null);
    await runPlaylistsSync(config, 'u1');
    expect(putCollections).toHaveBeenCalledWith('table', 'u1', []);
    expect(deleteCollections).toHaveBeenCalledWith('table', 'u1', [
      'youtube#PL1',
      'youtube#OLD'
    ]);
  });
});
