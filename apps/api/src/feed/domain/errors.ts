/** The cursor is malformed, too long, or belongs to another user. */
export class InvalidCursorError extends Error {
  constructor() {
    super('Invalid feed cursor.');
    this.name = 'InvalidCursorError';
  }
}
