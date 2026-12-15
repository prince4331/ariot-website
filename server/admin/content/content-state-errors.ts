/** Typed errors for unpublish and revision restoration (CMS03-C2). */

import { ContentWriteError } from './content-draft-errors';

/** The page is not currently PUBLISHED, so it cannot be unpublished. */
export class NotPublishedError extends ContentWriteError {
  constructor() {
    super('CONTENT_PAGE_NOT_PUBLISHED', 'The page is not currently published.');
    this.name = 'NotPublishedError';
  }
}

/** The requested revision does not exist for this page. */
export class RevisionNotFoundError extends ContentWriteError {
  constructor() {
    super('CONTENT_REVISION_NOT_FOUND', 'The requested revision was not found for this page.');
    this.name = 'RevisionNotFoundError';
  }
}
