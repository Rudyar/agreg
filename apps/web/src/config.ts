// Public values only. They come from apps/web/.env.local (see .env.example).

export type AppConfig = {
  /** https://cognito-idp.<region>.amazonaws.com/<UserPoolId> */
  cognitoAuthority: string;
  cognitoClientId: string;
  /** https://<prefix>.auth.<region>.amazoncognito.com, used for /logout */
  cognitoDomain: string;
};

export type ConfigResult =
  { ok: true; config: AppConfig } | { ok: false; missing: string[] };

export function loadConfig(): ConfigResult {
  const env = {
    VITE_COGNITO_AUTHORITY: import.meta.env.VITE_COGNITO_AUTHORITY,
    VITE_COGNITO_CLIENT_ID: import.meta.env.VITE_COGNITO_CLIENT_ID,
    VITE_COGNITO_DOMAIN: import.meta.env.VITE_COGNITO_DOMAIN
  };

  const missing = Object.entries(env)
    .filter(([, value]) => !value?.trim())
    .map(([key]) => key);
  if (missing.length > 0) return { ok: false, missing };

  return {
    ok: true,
    config: {
      cognitoAuthority: stripSlash(env.VITE_COGNITO_AUTHORITY ?? ''),
      cognitoClientId: (env.VITE_COGNITO_CLIENT_ID ?? '').trim(),
      cognitoDomain: stripSlash(env.VITE_COGNITO_DOMAIN ?? '')
    }
  };
}

function stripSlash(value: string) {
  return value.trim().replace(/\/+$/, '');
}
