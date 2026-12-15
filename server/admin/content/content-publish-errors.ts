/** Typed errors specific to content publishing (CMS03-C1). */

import { ContentWriteError } from './content-draft-errors';

/** A referenced media asset is missing, private, deleted, or the wrong kind. */
export class InvalidMediaReferenceError extends ContentWriteError {
  constructor() {
    super('CONTENT_MEDIA_INVALID', 'A referenced image is not available for publication.');
    this.name = 'InvalidMediaReferenceError';
  }
}

/** Archived pages cannot be published. */
export class ArchivedPageError extends ContentWriteError {
  constructor() {
    super('CONTENT_PAGE_ARCHIVED', 'Archived pages cannot be published.');
    this.name = 'ArchivedPageError';
  }
}
