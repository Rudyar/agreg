import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GoogleAuthRevokedError,
  refreshAccessToken
} from '../../../../src/youtube/infrastructure/google-oauth';

/** The next fetch answers this JSON with this status. */
function answer(status: number, body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })))
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('refreshAccessToken', () => {
  const client = { clientId: 'id', clientSecret: 'secret' };

  it('returns the new access token', async () => {
    answer(200, { access_token: 'a1', expires_in: 3599 });
    expect(await refreshAccessToken(client, 'r1')).toBe('a1');
  });

  it('turns invalid_grant into GoogleAuthRevokedError', async () => {
    answer(400, { error: 'invalid_grant' });
    await expect(refreshAccessToken(client, 'r1')).rejects.toBeInstanceOf(
      GoogleAuthRevokedError
    );
  });
});
