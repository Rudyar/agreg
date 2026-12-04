// WebSub signs every push: X-Hub-Signature = <method>=<hex HMAC of the raw
// body>, keyed with the hub.secret given at subscribe time. Google's hub
// does not document its method (sha1 in practice), so any method the spec
// allows is accepted.
import { hmacHex, safeEqual } from '../../../common/crypto';

const METHODS = new Set(['sha1', 'sha256', 'sha384', 'sha512']);

/**
 * True only when the header is well formed and matches the body. Never
 * throws: a malformed header is simply not a valid signature.
 */
export function verifySignature(
  header: string | undefined,
  secret: string,
  raw: Buffer
): boolean {
  if (!header) return false;
  const separator = header.indexOf('=');
  if (separator < 1) return false;

  const method = header.slice(0, separator).toLowerCase();
  const signature = header.slice(separator + 1).toLowerCase();
  if (!METHODS.has(method) || !/^[0-9a-f]+$/.test(signature)) return false;

  return safeEqual(signature, hmacHex(method, secret, raw));
}
