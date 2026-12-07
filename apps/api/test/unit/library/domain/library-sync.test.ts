import { describe, expect, it } from 'vitest';
import { toLibrarySyncResponse } from '../../../../src/library/domain/library-sync';

const now = new Date('2026-12-07T10:00:00.000Z');

describe('toLibrarySyncResponse', () => {
  it('is idle before the first refresh', () => {
    expect(toLibrarySyncResponse(null, now)).toEqual({ status: 'idle' });
  });

  it('reports an active run', () => {
    expect(
      toLibrarySyncResponse(
        { status: 'running', expiresAt: '2026-12-07T10:10:00.000Z' },
        now
      )
    ).toEqual({ status: 'running' });
  });

  it('reports an expired run as a timeout', () => {
    expect(
      toLibrarySyncResponse(
        { status: 'queued', expiresAt: '2026-12-07T09:59:00.000Z' },
        now
      )
    ).toEqual({ status: 'failed', error: 'timeout' });
  });

  it('passes the end of a run through', () => {
    expect(
      toLibrarySyncResponse(
        {
          status: 'failed',
          finishedAt: '2026-12-07T09:00:00.000Z',
          error: 'quota'
        },
        now
      )
    ).toEqual({
      status: 'failed',
      finishedAt: '2026-12-07T09:00:00.000Z',
      error: 'quota'
    });
  });
});
