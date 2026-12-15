/** Pure lifecycle model (CMS04-C): single-flight operations, explicit dirty/conflict/committed-unrefreshed states. No network here. */

import type { RoboticsContent } from '@/lib/content/robotics-content-schema';
import type { ContentPageReadDto } from '@/server/admin/content/content-read-types';
import {
  cloneDocument,
  isDocumentDirty,
  serializeEditorDocument,
  withSection,
  type EditorSectionId,
} from './content-editor-state';
import type { ContentApiClientError } from './content-api-client';
export {
  applyCommittedRefreshFailure,
  applyOperationError,
  applyReconciliationConflict,
} from './content-editor-failures';
// Keep type import used for re-export compatibility.
export type { ContentApiClientError };

export type OperationKind =
  | 'save'
  | 'publish'
  | 'unpublish'
  | 'restore'
  | 'refresh'
  | 'reload'
  | 'revalidate';
export type ConfirmedStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface LifecycleCapabilities {
  canWrite: boolean;
  canPublish: boolean;
  canUnpublish: boolean;
  canRestore: boolean;
}

export interface EditorLifecycleState {
  /** Latest confirmed saved document (reset target). */
  baseline: RoboticsContent;
  /** Current editable document. */
  current: RoboticsContent;
  /** Latest confirmed concurrency token. */
  token: string;
  status: ConfirmedStatus;
  publishedAt: string | null;
  /** Snapshot of the last confirmed published document, if refreshed. */
  publishedDocument: RoboticsContent | null;
  revisions: ContentPageReadDto['revisions'];
  operation: OperationKind | null;
  /** Exact document captured when the in-flight operation began. */
  submittedSnapshot: RoboticsContent | null;
  conflict: boolean;
  committedUnrefreshed: boolean;
  cacheRevalidationWarning?: boolean;
  error: { code: string; message: string } | null;
  notice: string | null;
}

export function createEditorLifecycleState(
  dto: Pick<ContentPageReadDto, 'draft' | 'published' | 'status' | 'publishedAt' | 'updatedAt'>,
): EditorLifecycleState {
  return {
    baseline: cloneDocument(dto.draft),
    current: cloneDocument(dto.draft),
    token: dto.updatedAt,
    status: dto.status,
    publishedAt: dto.publishedAt,
    publishedDocument: dto.published ? cloneDocument(dto.published) : null,
    revisions: undefined,
    operation: null,
    submittedSnapshot: null,
    conflict: false,
    committedUnrefreshed: false,
    cacheRevalidationWarning: false,
    error: null,
    notice: null,
  };
}

export function isDirty(state: EditorLifecycleState): boolean {
  return isDocumentDirty(state.baseline, state.current);
}

export function editSection<K extends EditorSectionId>(
  state: EditorLifecycleState,
  section: K,
  value: RoboticsContent[K],
): EditorLifecycleState {
  return { ...state, current: withSection(state.current, section, value) };
}

/** Reset restores the MOST RECENTLY SAVED baseline; never clears conflict or committed-unrefreshed state. */
export function discardToBaseline(state: EditorLifecycleState): EditorLifecycleState {
  return {
    ...state,
    current: cloneDocument(state.baseline),
    error: state.conflict ? state.error : null,
    notice: state.conflict
      ? state.notice
      : state.committedUnrefreshed
        ? state.notice
        : 'Unsaved changes discarded.',
  };
}

// ── Availability ──────────────────────────────────────────────────────────────

export interface OperationContext {
  capabilities: LifecycleCapabilities;
  valid: boolean;
  /** Server-derived read-only (no write grant or archived page). */
  readOnly: boolean;
}

export function canSave(state: EditorLifecycleState, ctx: OperationContext): boolean {
  return (
    !ctx.readOnly &&
    ctx.capabilities.canWrite &&
    state.status !== 'ARCHIVED' &&
    ctx.valid &&
    state.operation === null &&
    !state.committedUnrefreshed &&
    !state.conflict
  );
}

export function canPublishNow(state: EditorLifecycleState, ctx: OperationContext): boolean {
  return (
    ctx.capabilities.canPublish &&
    state.status !== 'ARCHIVED' &&
    !isDirty(state) &&
    state.operation === null &&
    !state.committedUnrefreshed &&
    !state.conflict
  );
}

export function canUnpublishNow(state: EditorLifecycleState, ctx: OperationContext): boolean {
  return (
    ctx.capabilities.canUnpublish &&
    state.status === 'PUBLISHED' &&
    !isDirty(state) &&
    state.operation === null &&
    !state.committedUnrefreshed &&
    !state.conflict
  );
}

export function canRestoreNow(
  state: EditorLifecycleState,
  ctx: OperationContext & { discardConfirmed?: boolean },
): boolean {
  return (
    ctx.capabilities.canRestore &&
    ctx.capabilities.canWrite &&
    ctx.capabilities.canPublish &&
    state.status !== 'ARCHIVED' &&
    state.operation === null &&
    !state.committedUnrefreshed &&
    !state.conflict &&
    (!isDirty(state) || ctx.discardConfirmed === true)
  );
}

/** Begin an operation; returns null when a mutation may not start (incl. duplicates). */
export function beginOperation(
  state: EditorLifecycleState,
  kind: OperationKind,
  ctx: OperationContext & { discardConfirmed?: boolean },
): EditorLifecycleState | null {
  if (state.operation !== null) return null;
  if (kind === 'refresh' || kind === 'reload') {
    return { ...state, operation: kind, error: null, notice: null };
  }
  if (kind === 'revalidate') {
    if (!ctx.capabilities.canPublish) return null;
    return { ...state, operation: kind, error: null, notice: null };
  }
  if (state.committedUnrefreshed || state.conflict) return null;
  const allowed =
    kind === 'save'
      ? canSave(state, ctx)
      : kind === 'publish'
        ? canPublishNow(state, ctx)
        : kind === 'unpublish'
          ? canUnpublishNow(state, ctx)
          : canRestoreNow(state, ctx);
  if (!allowed) return null;
  return {
    ...state,
    operation: kind,
    submittedSnapshot: cloneDocument(state.current),
    conflict: false,
    error: null,
    notice: null,
  };
}

// ── Success transitions ──────────────────────────────────────────────────────

/**
 * Save committed. `canonical` is the server-normalized saved document
 * (from the post-save GET when available); edits made after submission
 * remain dirty against the new baseline instead of being silently dropped.
 */
export function applySaveSuccess(
  state: EditorLifecycleState,
  canonical: RoboticsContent,
  newToken: string,
  opts: { keepOperation?: boolean } = {},
): EditorLifecycleState {
  return {
    ...state,
    baseline: cloneDocument(canonical),
    token: newToken,
    operation: opts.keepOperation ? state.operation : null,
    submittedSnapshot: opts.keepOperation ? state.submittedSnapshot : null,
    conflict: false,
    notice: 'Draft saved.',
  };
}

export function applyPublishSuccess(
  state: EditorLifecycleState,
  result: {
    publishedAt: string;
    revision: number;
    updatedAt: string;
    cacheRevalidationWarning?: boolean;
  },
  opts: { keepOperation?: boolean } = {},
): EditorLifecycleState {
  return {
    ...state,
    status: 'PUBLISHED',
    publishedAt: result.publishedAt,
    publishedDocument: state.submittedSnapshot
      ? cloneDocument(state.submittedSnapshot)
      : state.baseline,
    token: result.updatedAt,
    operation: opts.keepOperation ? state.operation : null,
    submittedSnapshot: opts.keepOperation ? state.submittedSnapshot : null,
    conflict: false,
    cacheRevalidationWarning: Boolean(result.cacheRevalidationWarning),
    notice: `Published (revision ${result.revision}).`,
  };
}

export function applyUnpublishSuccess(
  state: EditorLifecycleState,
  result: { updatedAt: string; cacheRevalidationWarning?: boolean },
  opts: { keepOperation?: boolean } = {},
): EditorLifecycleState {
  return {
    ...state,
    status: 'DRAFT',
    publishedAt: null,
    publishedDocument: null,
    token: result.updatedAt,
    operation: opts.keepOperation ? state.operation : null,
    submittedSnapshot: opts.keepOperation ? state.submittedSnapshot : null,
    conflict: false,
    cacheRevalidationWarning: Boolean(result.cacheRevalidationWarning),
    notice: 'Unpublished. The saved draft and revision history are preserved.',
  };
}

/** Authorized refresh applied after a committed mutation or on user demand. */
export function applyRefresh(
  state: EditorLifecycleState,
  dto: ContentPageReadDto,
  opts: { replaceCurrent: boolean; notice?: string | null },
): EditorLifecycleState {
  return {
    ...state,
    baseline: cloneDocument(dto.draft),
    current: opts.replaceCurrent ? cloneDocument(dto.draft) : state.current,
    token: dto.updatedAt,
    status: dto.status,
    publishedAt: dto.publishedAt,
    publishedDocument: dto.published ? cloneDocument(dto.published) : null,
    revisions: dto.revisions ?? state.revisions,
    operation: null,
    submittedSnapshot: null,
    committedUnrefreshed: false,
    conflict: false,
    error: null,
    notice: opts.notice !== undefined ? opts.notice : state.notice,
  };
}

/** Canonical client-side form of a submitted document (same CMS01 schema). */
export function canonicalDocument(document: RoboticsContent): RoboticsContent {
  return serializeEditorDocument(document);
}
