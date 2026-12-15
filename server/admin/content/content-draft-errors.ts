/** Typed, user-safe errors for the admin content draft-write service. */

export class ContentWriteError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ContentWriteError';
    this.code = code;
  }
}

/** The expectedUpdatedAt token does not match the stored row. */
export class VersionConflictError extends ContentWriteError {
  constructor() {
    super('CONTENT_VERSION_CONFLICT', 'This content was updated elsewhere. Reload and try again.');
    this.name = 'VersionConflictError';
  }
}

/** A database failure that is not a missing store or a version conflict. */
export class DatabaseFailureError extends ContentWriteError {
  constructor() {
    super('CONTENT_DATABASE_FAILURE', 'The content could not be saved.');
    this.name = 'DatabaseFailureError';
  }
}
