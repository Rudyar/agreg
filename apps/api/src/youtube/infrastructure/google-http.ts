// The HTTP side of every Google call: fetch with a timeout, Google's error
// format, and a schema check on every answer. The schemas list only the
// fields we read: a shape change at Google fails loudly instead of writing
// undefined.
import { z } from 'zod';

const YOUTUBE_API = 'https://www.googleapis.com/youtube/v3';

const TIMEOUT_MS = 5000;

/** Any other error answer from Google. Carries Google's error code only. */
export class GoogleApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super(`Google answered ${status} ${code}`);
    this.name = 'GoogleApiError';
    this.status = status;
    this.code = code;
  }
}

export async function postForm<T>(
  url: string,
  schema: z.ZodType<T>,
  form: Record<string, string>
) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  return readResponse(response, schema);
}

/** As the user, with their OAuth access token. */
export function getYouTube<T>(
  accessToken: string,
  path: string,
  schema: z.ZodType<T>,
  query: Record<string, string>
) {
  return fetchYouTube(path, schema, query, {
    authorization: `Bearer ${accessToken}`
  });
}

/** Public data, with the project's API key: no user needed. */
export function getPublicYouTube<T>(
  apiKey: string,
  path: string,
  schema: z.ZodType<T>,
  query: Record<string, string>
) {
  return fetchYouTube(path, schema, { ...query, key: apiKey }, {});
}

async function fetchYouTube<T>(
  path: string,
  schema: z.ZodType<T>,
  query: Record<string, string>,
  headers: Record<string, string>
) {
  const response = await fetch(
    `${YOUTUBE_API}${path}?${new URLSearchParams(query).toString()}`,
    { headers, signal: AbortSignal.timeout(TIMEOUT_MS) }
  );
  return readResponse(response, schema);
}

async function readResponse<T>(
  response: Response,
  schema: z.ZodType<T>
): Promise<T> {
  const text = await response.text();
  const body = parseJson(text);
  if (!response.ok) throw new GoogleApiError(response.status, errorCode(body));

  const result = schema.safeParse(body);
  if (!result.success) {
    // Paths and codes only: the body can hold a token.
    console.error('unexpected Google response', {
      url: response.url.split('?')[0],
      issues: result.error.issues
        .slice(0, 5)
        .map(issue => `${issue.path.join('.')}: ${issue.code}`)
    });
    throw new GoogleApiError(response.status, 'bad_response');
  }
  return result.data;
}

function parseJson(text: string): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    // An HTML error page, for example. The status code still tells the story.
    return undefined;
  }
}

/**
 * The token endpoint answers { error: 'invalid_grant' }, the YouTube API
 * answers { error: { errors: [{ reason: 'quotaExceeded' }] } }.
 */
const GoogleErrorBody = z.object({
  error: z.union([
    z.string(),
    z.object({
      errors: z.array(z.object({ reason: z.string().optional() }))
    })
  ])
});

function errorCode(body: unknown): string {
  const result = GoogleErrorBody.safeParse(body);
  if (!result.success) return 'unknown';
  const { error } = result.data;
  if (typeof error === 'string') return error;
  return error.errors[0]?.reason ?? 'unknown';
}
