// What can go wrong when saving progress, in domain terms. The handler maps
// each one to an HTTP status.

/** Base class: an expected outcome the user can act on, not a bug. */
export class ProgressError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** No such item, or the URL cannot name one: 404. */
export class ItemNotFoundError extends ProgressError {
  constructor() {
    super('Item not found.');
  }
}

/** The body is neither a position nor a watched flag: 400. */
export class InvalidProgressError extends ProgressError {
  constructor() {
    super('Send positionSeconds or watched.');
  }
}
