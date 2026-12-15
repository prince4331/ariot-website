import type { ContentApiClientError } from './content-api-client';
import type { EditorLifecycleState } from './content-editor-operations';

/** A mutation committed but the follow-up refresh failed: block mutations, never misreport. */
export function applyCommittedRefreshFailure(
  state: EditorLifecycleState,
  notice: string,
): EditorLifecycleState {
  return {
    ...state,
    operation: null,
    submittedSnapshot: null,
    committedUnrefreshed: true,
    error: null,
    notice,
  };
}

/** Post-commit GET returned a different version than the committed mutation token. */
export function applyReconciliationConflict(
  state: EditorLifecycleState,
  committedToken: string,
  message: string,
): EditorLifecycleState {
  return {
    ...state,
    token: committedToken,
    operation: null,
    submittedSnapshot: null,
    committedUnrefreshed: false,
    conflict: true,
    error: { code: 'CONTENT_VERSION_CONFLICT', message },
    notice: message,
  };
}

const ACTIONABLE_MESSAGES: Record<string, string> = {
  CONTENT_MEDIA_INVALID:
    'A referenced image cannot be published. Use an approved bundled image or a public raster upload (JPEG, PNG, WebP, AVIF), then try again.',
  CONTENT_PAGE_ARCHIVED: 'This page is archived and cannot be published.',
  CONTENT_PAGE_NOT_PUBLISHED: 'This page is not currently published.',
  CONTENT_REVISION_NOT_FOUND: 'That revision no longer exists. Refresh the revision list.',
  CONTENT_STORE_UNAVAILABLE: 'The content store is unavailable. Your local edits are preserved.',
};

export function applyOperationError(
  state: EditorLifecycleState,
  error: ContentApiClientError,
): EditorLifecycleState {
  const isConflict = error.code === 'CONTENT_VERSION_CONFLICT';
  return {
    ...state,
    operation: null,
    submittedSnapshot: null,
    conflict: isConflict,
    error: {
      code: error.code,
      message: ACTIONABLE_MESSAGES[error.code] ?? error.message,
    },
    notice: isConflict
      ? 'Another operation changed the saved page. Your local edits are preserved — review them, then reload the saved version explicitly if you want to discard them.'
      : null,
  };
}
