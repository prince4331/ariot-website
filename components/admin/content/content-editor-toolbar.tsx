/**
 * Editor toolbar (CMS04-C): operation status + Save / Preview / Publish /
 * Unpublish / Reset / Refresh controls. Visibility and disabled states are
 * derived in the operations model; every control here is functional.
 */

'use client';

import {
  AlertCircle,
  CheckCircle,
  Eye,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Undo2,
} from 'lucide-react';
import { AdminStatusChip } from '@/components/admin/admin-status-chip';
import type { EditorLifecycleState } from './content-editor-operations';

interface ToolbarProps {
  state: EditorLifecycleState;
  dirty: boolean;
  valid: boolean;
  readOnly: boolean;
  canSaveAction: boolean;
  canPublishAction: boolean;
  canUnpublishAction: boolean;
  previewOpen: boolean;
  onSave: () => void;
  onPublish: () => void;
  onUnpublish: () => void;
  onReset: () => void;
  onTogglePreview: () => void;
  onRetryRefresh: () => void;
  onRetryCacheRevalidation?: () => void;
  onReloadSaved: () => void;
}

const btnBase =
  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors duration-200 focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40';
const primaryBtn = `${btnBase} bg-cyan-400 text-bg-base font-semibold hover:bg-cyan-300 focus-visible:ring-cyan-400`;
const ghostBtn = `${btnBase} border-steel-700 bg-bg-elevated text-steel-200 border hover:border-cyan-400 focus-visible:ring-cyan-400`;

export function ContentEditorToolbar({
  state,
  dirty,
  valid,
  readOnly,
  canSaveAction,
  canPublishAction,
  canUnpublishAction,
  previewOpen,
  onSave,
  onPublish,
  onUnpublish,
  onReset,
  onTogglePreview,
  onRetryRefresh,
  onRetryCacheRevalidation,
  onReloadSaved,
}: ToolbarProps) {
  const busy = state.operation !== null;
  const statusLabel =
    state.operation === 'save'
      ? 'Saving…'
      : state.operation === 'publish'
        ? 'Publishing…'
        : state.operation === 'unpublish'
          ? 'Unpublishing…'
          : state.operation === 'restore'
            ? 'Restoring…'
            : state.operation === 'refresh'
              ? 'Refreshing…'
              : state.operation === 'reload'
                ? 'Reloading…'
                : state.operation === 'revalidate'
                  ? 'Refreshing cache…'
                  : state.conflict
                    ? 'Version conflict'
                    : state.error
                      ? 'Operation failed'
                      : dirty
                        ? 'Unsaved changes'
                        : 'Saved';

  return (
    <div className="space-y-3">
      <div className="border-steel-800 bg-bg-raised flex flex-wrap items-center gap-2 rounded-lg border p-3">
        {busy ? (
          <span className="text-steel-300 inline-flex items-center gap-1.5 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> {statusLabel}
          </span>
        ) : dirty ? (
          <AdminStatusChip variant="warning" label="Unsaved changes" dot />
        ) : state.conflict ? (
          <AdminStatusChip variant="danger" label="Version conflict" dot />
        ) : state.error ? (
          <AdminStatusChip variant="danger" label="Operation failed" dot />
        ) : (
          <AdminStatusChip variant="success" label="Saved" dot />
        )}
        {valid ? (
          <span className="text-success inline-flex items-center gap-1.5 text-sm">
            <CheckCircle className="h-4 w-4" aria-hidden /> Local validation passes
          </span>
        ) : (
          <span className="text-danger inline-flex items-center gap-1.5 text-sm">
            <AlertCircle className="h-4 w-4" aria-hidden /> Validation issues below
          </span>
        )}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onTogglePreview}
            aria-pressed={previewOpen}
            className={ghostBtn}
          >
            <Eye className="h-4 w-4" aria-hidden /> {previewOpen ? 'Hide preview' : 'Draft Preview'}
          </button>
          {!readOnly && (
            <button type="button" disabled={!dirty || busy} onClick={onReset} className={ghostBtn}>
              <RotateCcw className="h-4 w-4" aria-hidden /> Reset changes
            </button>
          )}
          {!readOnly && (
            <button
              type="button"
              disabled={!canSaveAction}
              onClick={onSave}
              title={valid ? undefined : 'Fix validation issues before saving'}
              className={primaryBtn}
            >
              <Save className="h-4 w-4" aria-hidden /> Save Draft
            </button>
          )}
          {canPublishAction && (
            <button type="button" disabled={busy} onClick={onPublish} className={primaryBtn}>
              <Send className="h-4 w-4" aria-hidden /> Publish
            </button>
          )}
          {canUnpublishAction && (
            <button type="button" disabled={busy} onClick={onUnpublish} className={ghostBtn}>
              <Undo2 className="h-4 w-4" aria-hidden /> Unpublish
            </button>
          )}
        </div>
      </div>

      {state.error && (
        <div role="alert" className="border-danger/30 bg-danger/10 rounded-md border px-3 py-2">
          <p className="text-steel-100 text-sm font-medium">{state.error.message}</p>
          <p className="text-steel-400 mt-0.5 text-xs">
            Code <span className="font-mono">{state.error.code}</span> — your local edits are
            preserved.
          </p>
          {state.conflict && (
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={onReloadSaved} className={ghostBtn}>
                <RefreshCw className="h-4 w-4" aria-hidden /> Reload saved version…
              </button>
            </div>
          )}
          <p className="text-steel-500 mt-1 text-xs">
            Tip: before reloading, copy any local text you want to keep.
          </p>
        </div>
      )}

      {state.committedUnrefreshed && (
        <div role="alert" className="border-warning/30 bg-warning/10 rounded-md border px-3 py-2">
          <p className="text-steel-100 text-sm font-medium">
            The last change was saved on the server, but refreshing the editor failed.
          </p>
          <p className="text-steel-400 mt-0.5 text-xs">
            Further saving/publishing is paused until the refresh succeeds, so a stale token can
            never overwrite newer content.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={onRetryRefresh}
            className={`${ghostBtn} mt-2`}
          >
            <RefreshCw className="h-4 w-4" aria-hidden /> Retry refresh
          </button>
        </div>
      )}

      {state.cacheRevalidationWarning && (
        <div role="alert" className="border-warning/30 bg-warning/10 rounded-md border px-3 py-2">
          <p className="text-steel-100 text-sm font-medium">
            Saved to database, but refreshing the public page cache failed.
          </p>
          <p className="text-steel-400 mt-0.5 text-xs">
            Public visitors may see the previous cached state until the cache is refreshed.
          </p>
          {onRetryCacheRevalidation && (
            <button
              type="button"
              disabled={busy}
              onClick={onRetryCacheRevalidation}
              className={`${ghostBtn} mt-2`}
            >
              <RefreshCw className="h-4 w-4" aria-hidden /> Retry public cache refresh
            </button>
          )}
        </div>
      )}

      {state.notice && !state.error && !state.committedUnrefreshed && (
        <p role="status" className="text-success text-sm">
          {state.notice}
        </p>
      )}
    </div>
  );
}
