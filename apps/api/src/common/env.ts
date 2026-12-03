import type { z } from 'zod';

/**
 * The Lambda environment, checked against the schema. Names every missing or
 * invalid variable at once, never their values.
 */
export function readEnv<T>(schema: z.ZodType<T>): T {
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const names = result.error.issues.map(issue => issue.path.join('.'));
    throw new Error(`Invalid environment: ${names.join(', ')}`);
  }
  return result.data;
}
