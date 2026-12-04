import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifySignature } from '../../../../../src/youtube/webhook/domain/hub-signature';

const secret = 'test-secret';
const body = Buffer.from('<feed>é</feed>', 'utf8');
const sign = (method: string, key = secret) =>
  `${method}=${createHmac(method, key).update(body).digest('hex')}`;

describe('verifySignature', () => {
  it.each(['sha1', 'sha256', 'sha384', 'sha512'])('accepts %s', method => {
    expect(verifySignature(sign(method), secret, body)).toBe(true);
  });

  it('accepts an upper-case method and hex', () => {
    expect(verifySignature(sign('sha1').toUpperCase(), secret, body)).toBe(
      true
    );
  });

  it('rejects a signature made with another secret', () => {
    expect(verifySignature(sign('sha1', 'other'), secret, body)).toBe(false);
  });

  it('rejects a body changed after signing', () => {
    expect(
      verifySignature(sign('sha1'), secret, Buffer.from('<feed>e</feed>'))
    ).toBe(false);
  });

  it.each([
    undefined,
    '',
    'sha1',
    '=abcd',
    'sha1=',
    'sha1=00',
    'sha1=not-hex',
    'md5=0123456789abcdef0123456789abcdef'
  ])('rejects the header %s without throwing', header => {
    expect(verifySignature(header, secret, body)).toBe(false);
  });
});
