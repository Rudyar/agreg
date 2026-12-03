/** Runs `run` on every value, at most `size` at the same time. */
export async function inChunks<T>(
  values: readonly T[],
  size: number,
  run: (value: T) => Promise<void>
): Promise<void> {
  for (let i = 0; i < values.length; i += size) {
    await Promise.all(values.slice(i, i + size).map(run));
  }
}

/** Splits a list into groups of at most `size`. */
export function chunk<T>(values: readonly T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let i = 0; i < values.length; i += size) {
    groups.push(values.slice(i, i + size));
  }
  return groups;
}

/** Growing pause between retries: 200 ms, 400 ms, 800 ms... */
export function backoff(attempt: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 100 * 2 ** attempt));
}
