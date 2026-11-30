import type { User } from 'oidc-client-ts';
import { getAppConfig, getUserManager } from './userManager';

const SIGNED_OUT_REASON_KEY = 'agreg.signedOutReason';

export type SignedOutReason = 'expired';

let refreshing: Promise<User | null> | null = null;

/**
 * Refreshes the tokens with the refresh token. Calls made while a refresh is
 * running share it, so N failing requests cause one refresh, not N.
 */
export function refreshSession(): Promise<User | null> {
  refreshing ??= getUserManager()
    .signinSilent()
    .catch((error: unknown) => {
      console.warn('Token refresh failed', error);
      return null;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/**
 * Returns a user with a valid access token, refreshing first if it has
 * expired (laptop asleep, renew timer missed). Null means signed out.
 */
export async function getValidUser(): Promise<User | null> {
  // Read from storage every time: another tab may have refreshed the tokens.
  const user = await getUserManager().getUser();
  if (!user) return null;
  if (!user.expired) return user;
  if (!user.refresh_token) return null;
  return refreshSession();
}

/** Local sign-out after the session can't be recovered. */
export async function endExpiredSession(): Promise<void> {
  rememberSignedOutReason('expired');
  await getUserManager().removeUser();
}

/**
 * Full sign-out: revoke the refresh token, clear local tokens, then end the
 * Cognito session so the next sign-in goes through Cognito again.
 */
export async function signOut(): Promise<void> {
  const userManager = getUserManager();
  const { cognitoDomain, cognitoClientId } = getAppConfig();

  try {
    await userManager.revokeTokens(['refresh_token']);
  } catch (error) {
    // Never block sign-out on this, the local session still goes away.
    console.warn('Refresh token revocation failed', error);
  }
  await userManager.removeUser();

  const logoutUrl = new URL('/logout', cognitoDomain);
  logoutUrl.searchParams.set('client_id', cognitoClientId);
  // Must match a logout URL on the app client exactly, trailing slash included.
  logoutUrl.searchParams.set('logout_uri', `${window.location.origin}/`);
  window.location.assign(logoutUrl.toString());
}

function rememberSignedOutReason(reason: SignedOutReason) {
  try {
    sessionStorage.setItem(SIGNED_OUT_REASON_KEY, reason);
  } catch {
    // Storage blocked: the sign-in screen just shows no message.
  }
}

/** Reads and clears why the user was signed out, if any. */
export function takeSignedOutReason(): SignedOutReason | null {
  try {
    const value = sessionStorage.getItem(SIGNED_OUT_REASON_KEY);
    sessionStorage.removeItem(SIGNED_OUT_REASON_KEY);
    return value === 'expired' ? value : null;
  } catch {
    return null;
  }
}
