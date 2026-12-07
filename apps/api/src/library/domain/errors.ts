// What can go wrong in the library, in domain terms. The handler maps each
// one to an HTTP status.

/** Base class: an expected outcome the user can act on, not a bug. */
export class LibraryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** No such collection for this user: 404. */
export class CollectionNotFoundError extends LibraryError {
  constructor() {
    super('Collection not found.');
  }
}

/** The cursor is not an offset: 400. */
export class InvalidCursorError extends LibraryError {
  constructor() {
    super('Invalid cursor.');
  }
}

/** Refresh asked with no usable YouTube connection: 409. */
export class SourceNotConnectedError extends LibraryError {
  constructor() {
    super('YouTube is not connected.');
  }
}

export class SourceNeedsReconnectError extends LibraryError {
  constructor() {
    super('YouTube access expired. Reconnect.');
  }
}
