import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';

const client = new SSMClient({});

// One read per parameter per container: values only change on a redeploy.
const cache = new Map<string, Promise<string>>();

/** Decrypted value of a SecureString parameter. */
export function getSecureParameter(name: string): Promise<string> {
  const cached = cache.get(name);
  if (cached) return cached;

  const value = readParameter(name);
  cache.set(name, value);
  // A failed read must not stay cached, the next request tries again.
  value.catch(() => cache.delete(name));
  return value;
}

async function readParameter(name: string): Promise<string> {
  const result = await client.send(
    new GetParameterCommand({ Name: name, WithDecryption: true })
  );
  const value = result.Parameter?.Value;
  if (!value) throw new Error(`SSM parameter ${name} is empty`);
  return value;
}
