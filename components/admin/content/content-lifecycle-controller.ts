/**
 * Single-flight lifecycle coordinator for the CMS editor (CMS04-C-R).
 *
 * Pure TypeScript + dependency-injected API/confirm seams so the exact
 * production orchestration is directly testable with controlled deferred promises.
 */

import type { RoboticsContent } from '@/lib/content/robotics-content-schema';
import {
  serializeEditorDocument,
  validateEditorDocument,
  type EditorSectionId,
} from './content-editor-state';
import {
  applyOperationError,
  applyPublishSuccess,
  applySaveSuccess,
  applyUnpublishSuccess,
  beginOperation,
  createEditorLifecycleState,
  discardToBaseline,
  editSection,
  isDirty,
  type EditorLifecycleState,
  type LifecycleCapabilities,
  type OperationContext,
  type OperationKind,
} from './content-editor-operations';
import {
  runPostCommitReconcile,
  runReloadSaved,
  runRetryRefresh,
  toClientError,
  type ContentLifecycleApi,
  type ControllerOptions,
} from './content-lifecycle-recovery';

export type { ContentLifecycleApi, ControllerOptions };

export function createContentLifecycleController(opts: ControllerOptions) {
  let state = createEditorLifecycleState(opts.initialDto);
  let capabilities = opts.capabilities;
  let readOnly = opts.readOnly;
  let activeLock: OperationKind | null = null;
  let disposed = false;
  let epoch = 0;
  let revisionSeq = 0;
  let revisionsLocked = false;
  let replaceOnRefresh = false;
  let pendingCommittedToken: string | null = null;

  const isAlive = (myEpoch: number) => !disposed && myEpoch === epoch;

  const commitState = (next: EditorLifecycleState) => {
    state = next;
    opts.onStateChange(state);
  };

  const getCtx = (): OperationContext => ({
    capabilities,
    valid: validateEditorDocument(state.current).valid,
    readOnly,
  });

  const makeReconcileCtx = (myEpoch: number) => ({
    pageKey: opts.pageKey,
    api: opts.api,
    isAlive: () => isAlive(myEpoch),
    commitState,
    onResetKey: opts.onResetKey,
    onRevisionsLocked: () => {
      revisionsLocked = true;
    },
    setPendingRecovery: (token: string | null, replaceCurrent: boolean) => {
      pendingCommittedToken = token;
      replaceOnRefresh = replaceCurrent;
    },
  });

  const runLocked = async (
    kind: OperationKind,
    discardConfirmed: boolean | undefined,
    fn: (begun: EditorLifecycleState, myEpoch: number) => Promise<void>,
  ) => {
    if (disposed || activeLock !== null) return;
    const begun = beginOperation(state, kind, { ...getCtx(), discardConfirmed });
    if (!begun) return;
    activeLock = kind;
    const myEpoch = epoch;
    commitState(begun);
    try {
      await fn(begun, myEpoch);
    } catch (error) {
      if (isAlive(myEpoch)) commitState(applyOperationError(state, toClientError(error)));
    } finally {
      if (isAlive(myEpoch)) activeLock = null;
    }
  };

  const loadInitialRevisions = async () => {
    const myEpoch = epoch;
    const mySeq = ++revisionSeq;
    try {
      const dto = await opts.api.getContent(opts.pageKey, true);
      if (!isAlive(myEpoch) || mySeq !== revisionSeq || revisionsLocked) return;
      commitState({ ...state, revisions: dto.revisions ?? [] });
    } catch {
      if (!isAlive(myEpoch) || mySeq !== revisionSeq || revisionsLocked) return;
      commitState({
        ...state,
        revisions: state.revisions ?? [],
        notice: state.notice ?? 'Revision history could not be loaded yet.',
      });
    }
  };

  const save = () =>
    runLocked('save', undefined, async (begun, myEpoch) => {
      const submitted = serializeEditorDocument(begun.submittedSnapshot as RoboticsContent);
      const result = await opts.api.saveDraft(opts.pageKey, submitted, begun.token);
      if (!isAlive(myEpoch)) return;
      const committed = applySaveSuccess(state, submitted, result.updatedAt, {
        keepOperation: true,
      });
      await runPostCommitReconcile(
        makeReconcileCtx(myEpoch),
        committed,
        result.updatedAt,
        true,
        'Draft saved.',
        'Draft saved, but refreshing the canonical saved content failed. Retry the refresh before saving again.',
      );
    });

  const publish = async () => {
    if (disposed || activeLock !== null) return;
    if (
      !opts.confirm(
        'Publish the saved draft? The CMS publication state will update (the public page reflects it after CMS05 integration).',
      )
    )
      return;
    await runLocked('publish', undefined, async (begun, myEpoch) => {
      const result = await opts.api.publish(opts.pageKey, begun.token);
      if (!isAlive(myEpoch)) return;
      const committed = applyPublishSuccess(state, result, { keepOperation: true });
      commitState(committed);
      await runPostCommitReconcile(
        makeReconcileCtx(myEpoch),
        committed,
        result.updatedAt,
        false,
        `Published (revision ${result.revision}).`,
        'Published successfully, but refreshing revision history failed. Retry the refresh.',
      );
    });
  };

  const unpublish = async () => {
    if (disposed || activeLock !== null) return;
    if (
      !opts.confirm(
        'Unpublish this page? The saved draft and revision history are preserved; the public CMS state will update after CMS05 integration.',
      )
    )
      return;
    await runLocked('unpublish', undefined, async (begun, myEpoch) => {
      const result = await opts.api.unpublish(opts.pageKey, begun.token);
      if (!isAlive(myEpoch)) return;
      const committed = applyUnpublishSuccess(state, result, { keepOperation: true });
      commitState(committed);
      await runPostCommitReconcile(
        makeReconcileCtx(myEpoch),
        committed,
        result.updatedAt,
        false,
        'Unpublished. The saved draft and revision history are preserved.',
        'Unpublished successfully, but refreshing failed. Retry the refresh.',
      );
    });
  };

  const restore = async (revision: number) => {
    if (disposed || activeLock !== null) return;
    let discardConfirmed = false;
    if (isDirty(state)) {
      if (
        !opts.confirm(
          'You have unsaved local changes. Restoring discards them and replaces the draft. Continue?',
        )
      )
        return;
      discardConfirmed = true;
    }
    if (
      !opts.confirm(
        `Restore revision ${revision} into the saved draft? Published content stays unchanged and nothing is published automatically.`,
      )
    )
      return;
    await runLocked('restore', discardConfirmed, async (begun, myEpoch) => {
      const result = await opts.api.restore(opts.pageKey, revision, begun.token);
      if (!isAlive(myEpoch)) return;
      const committed: EditorLifecycleState = {
        ...state,
        token: result.updatedAt,
        status: result.status,
        publishedAt: result.publishedAt,
      };
      await runPostCommitReconcile(
        makeReconcileCtx(myEpoch),
        committed,
        result.updatedAt,
        true,
        `Revision ${result.revision} restored to the draft.`,
        'Restoration was saved, but refreshing the restored draft failed. Retry the refresh before editing further.',
      );
    });
  };

  const retryRefresh = () =>
    runLocked('refresh', undefined, async (_begun, myEpoch) => {
      await runRetryRefresh(
        makeReconcileCtx(myEpoch),
        () => state,
        pendingCommittedToken,
        replaceOnRefresh,
      );
    });

  const retryCacheRevalidation = () =>
    runLocked('revalidate', undefined, async (_begun, myEpoch) => {
      if (!opts.api.revalidate) return;
      await opts.api.revalidate(opts.pageKey);
      if (!isAlive(myEpoch)) return;
      commitState({
        ...state,
        operation: null,
        submittedSnapshot: null,
        cacheRevalidationWarning: false,
        error: null,
        notice: 'Public cache refreshed.',
      });
    });

  const reloadSaved = async () => {
    if (disposed || activeLock !== null) return;
    if (
      isDirty(state) &&
      !opts.confirm(
        'Discard your local edits and reload the saved version? This cannot be undone. Copy anything you need first.',
      )
    )
      return;
    await runLocked('reload', undefined, async (_begun, myEpoch) => {
      await runReloadSaved(makeReconcileCtx(myEpoch), () => state);
    });
  };

  const reset = () => {
    if (disposed || activeLock !== null || state.operation !== null) return;
    if (!isDirty(state)) return;
    if (!opts.confirm('Discard unsaved local changes and restore the most recently saved draft?'))
      return;
    commitState(discardToBaseline(state));
    opts.onResetKey();
  };

  const updateSection = <K extends EditorSectionId>(section: K, value: RoboticsContent[K]) => {
    if (disposed || readOnly || activeLock !== null || state.operation !== null) return;
    commitState(editSection(state, section, value));
  };

  const syncContext = (nextCaps: LifecycleCapabilities, nextReadOnly: boolean) => {
    capabilities = nextCaps;
    readOnly = nextReadOnly;
  };

  const dispose = () => {
    disposed = true;
    epoch += 1;
  };

  return {
    getState: () => state,
    isLocked: () => activeLock !== null,
    loadInitialRevisions,
    save,
    publish,
    unpublish,
    restore,
    retryRefresh,
    retryCacheRevalidation,
    reloadSaved,
    reset,
    updateSection,
    syncContext,
    dispose,
  };
}
