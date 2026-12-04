import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual
} from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const VERSION = 'v1';
const IV_BYTES = 12;
const KEY_BYTES = 32;

/** The AES key stored in SSM as base64. Throws if it is not 32 bytes. */
export function parseKey(base64: string): Buffer {
  const key = Buffer.from(base64, 'base64');
  if (key.length !== KEY_BYTES) {
    throw new Error(`Encryption key must be ${KEY_BYTES} bytes`);
  }
  return key;
}

/** AES-256-GCM. Returns `v1.<iv>.<tag>.<ciphertext>`, each part base64url. */
export function encrypt(plaintext: string, key: Buffer): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final()
  ]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv, tag, ciphertext]
    .map(part => (typeof part === 'string' ? part : part.toString('base64url')))
    .join('.');
}

/** Reverses encrypt. Throws if the value was tampered with or the key is wrong. */
export function decrypt(value: string, key: Buffer): string {
  const [version, iv, tag, ciphertext, ...rest] = value.split('.');
  if (version !== VERSION || !iv || !tag || !ciphertext || rest.length > 0) {
    throw new Error('Unknown ciphertext format');
  }
  const decipher = createDecipheriv(
    ALGORITHM,
    key,
    Buffer.from(iv, 'base64url')
  );
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64url')),
    decipher.final()
  ]).toString('utf8');
}

/** HMAC of `data` with `key`, as lowercase hex. */
export function hmacHex(
  algorithm: string,
  key: string | Buffer,
  data: string | Buffer
): string {
  return createHmac(algorithm, key).update(data).digest('hex');
}

/**
 * Compares two secret-derived values in constant time, so the answer time
 * does not reveal how many leading characters were right. Only the length,
 * which is public anyway, is compared directly.
 */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
}
