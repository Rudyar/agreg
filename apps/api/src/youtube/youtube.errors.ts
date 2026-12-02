// What can go wrong in the YouTube connection, in domain terms. The handler
// maps each one to an HTTP status; the service never knows about HTTP.

/** Base class: an expected outcome the user can act on, not a bug. */
export class YouTubeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** The redirect URI is not in YOUTUBE_REDIRECT_URIS. */
export class RedirectUriNotAllowedError extends YouTubeError {
  constructor() {
    super('Redirect URI not allowed.');
  }
}

/** The state is unknown, already used, expired, or from another user. */
export class InvalidOAuthStateError extends YouTubeError {
  constructor() {
    super('This connection link expired. Start again.');
  }
}

/** Google refused the authorization code: already used or too old. */
export class CodeRejectedError extends YouTubeError {
  constructor() {
    super('Google refused the code. Start again.');
  }
}

/** The user unticked YouTube access on the consent screen. */
export class ScopeNotGrantedError extends YouTubeError {
  constructor() {
    super('YouTube access was not granted. Tick it on the Google screen.');
  }
}

/** Google returned no refresh token, so background access is impossible. */
export class MissingRefreshTokenError extends YouTubeError {
  constructor() {
    super(
      'Google sent no refresh token. Remove Agreg from your Google account and try again.'
    );
  }
}

/** The Google account has no YouTube channel to read. */
export class NoChannelError extends YouTubeError {
  constructor() {
    super('This Google account has no YouTube channel.');
  }
}

export class NotConnectedError extends YouTubeError {
  constructor() {
    super('YouTube is not connected.');
  }
}

/** Google no longer accepts the stored refresh token. */
export class ReconnectRequiredError extends YouTubeError {
  constructor() {
    super('YouTube access expired. Reconnect.');
  }
}

/** A sync for this user is queued or running. */
export class SyncAlreadyRunningError extends YouTubeError {
  constructor() {
    super('A sync is already running.');
  }
}
