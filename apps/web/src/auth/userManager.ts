import { UserManager, WebStorageStateStore } from 'oidc-client-ts';
import type { AppConfig } from '@/config';

export const CALLBACK_PATH = '/auth/callback';

let instance: UserManager | undefined;
let appConfig: AppConfig | undefined;

/**
 * One UserManager for the whole app. React reads it through
 * react-oidc-context, plain modules (the API client) read it from here.
 */
export function createUserManager(config: AppConfig): UserManager {
  const origin = window.location.origin;
  appConfig = config;
  instance = new UserManager({
    authority: config.cognitoAuthority,
    client_id: config.cognitoClientId,
    // Both must match the URLs registered on the Cognito app client.
    redirect_uri: `${origin}${CALLBACK_PATH}`,
    post_logout_redirect_uri: `${origin}/`,
    response_type: 'code',
    scope: 'openid email profile',
    // Skip the Cognito provider chooser, Google is the only provider.
    extraQueryParams: { identity_provider: 'Google' },
    // Survives new tabs and browser restarts. See the plan doc on XSS.
    userStore: new WebStorageStateStore({ store: window.localStorage }),
    // Refreshes with the refresh token about 60s before expiry.
    automaticSilentRenew: true,
    // Cognito does not support the OIDC session iframe.
    monitorSession: false,
    // Profile comes from the ID token claims, no extra request.
    loadUserInfo: false
  });
  return instance;
}

export function getUserManager(): UserManager {
  if (!instance) throw new Error('UserManager used before createUserManager');
  return instance;
}

export function getAppConfig(): AppConfig {
  if (!appConfig) throw new Error('Config used before createUserManager');
  return appConfig;
}

/** localStorage key oidc-client-ts uses for the signed-in user. */
export function userStorageKey(): string {
  const { authority, client_id } = getUserManager().settings;
  return `oidc.user:${authority}:${client_id}`;
}
