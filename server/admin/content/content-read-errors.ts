/**
 * Typed, user-safe failures for the admin content read service (CMS03-B1).
 *
 * These are domain errors only. Route handlers/server actions translate the
 * `code` into responses. Messages never contain SQL, stack traces, or raw
 * document content.
 */

export class ContentReadError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ContentReadError';
    this.code = code;
  }
}

/** The requested key is not in the supported page allowlist. */
export class UnsupportedPageKeyError extends ContentReadError {
  constructor() {
    super('CONTENT_PAGE_UNSUPPORTED', 'This content page is not supported.');
    this.name = 'UnsupportedPageKeyError';
  }
}

/** No ContentPage row exists for the approved key. */
export class ContentPageNotFoundError extends ContentReadError {
  constructor() {
    super('CONTENT_PAGE_NOT_FOUND', 'The content page was not found.');
    this.name = 'ContentPageNotFoundError';
  }
}

/** Stored JSON is malformed, wrong-shaped, or has an unsupported schemaVersion. */
export class InvalidContentError extends ContentReadError {
  constructor() {
    super('CONTENT_INVALID', 'The stored content is invalid.');
    this.name = 'InvalidContentError';
  }
}

/** The content store is unavailable (e.g. CMS02 schema not present). */
export class ContentStoreUnavailableError extends ContentReadError {
  constructor() {
    super('CONTENT_STORE_UNAVAILABLE', 'The content store is unavailable.');
    this.name = 'ContentStoreUnavailableError';
  }
}
