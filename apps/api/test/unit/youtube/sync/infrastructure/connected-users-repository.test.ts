import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../../../../src/common/infrastructure/dynamo';
import { listConnectedUsers } from '../../../../../src/youtube/sync/infrastructure/connected-users-repository';

type QueryInput = {
  IndexName: string;
  ExpressionAttributeValues: Record<string, string>;
  ExclusiveStartKey?: unknown;
};
const inputs = (send: { mock: { calls: unknown[][] } }) =>
  send.mock.calls.map(([command]) => (command as { input: QueryInput }).input);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('listConnectedUsers', () => {
  it('reads user ids from PK on every page of GSI2', async () => {
    const send = vi
      .spyOn(db, 'send')
      .mockResolvedValueOnce({
        Items: [{ PK: 'USER#a' }, { PK: 'USER#b' }],
        LastEvaluatedKey: { PK: 'USER#b' }
      } as never)
      .mockResolvedValueOnce({ Items: [{ PK: 'USER#c' }] } as never);

    expect(await listConnectedUsers('table')).toEqual(['a', 'b', 'c']);

    const [first, second] = inputs(send);
    expect(first?.IndexName).toBe('GSI2');
    expect(first?.ExpressionAttributeValues[':pk']).toBe('CONNECTED#youtube');
    expect(second?.ExclusiveStartKey).toEqual({ PK: 'USER#b' });
  });
});
