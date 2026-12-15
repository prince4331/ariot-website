/**
 * Shared types and recovery/reconciliation runners for ContentLifecycleController (CMS04-C-R).
 */

import type { RoboticsContent } from '@/lib/content/robotics-content-schema';
import type { ContentPageReadDto } from '@/server/admin/content/content-read-types';
import {
  applyCommittedRefreshFailure,
  applyOperationError,
  applyReconciliationConflict,
  applyRefresh,
  type EditorLifecycleState,
  type LifecycleCapabilities,
} from './content-editor-operations';
import {
  ContentApiClientError,
  type DraftSaveApiResult,
  type PublishApiResult,
  type RestoreApiResult,
  type UnpublishApiResult,
} from './content-api-client';

export interface ContentLifecycleApi {
  getContent(pageKey: string, includeRevisions?: boolean): Promise<ContentPageReadDto>;
  saveDraft(
    pageKey: string,
    document: RoboticsContent,
    expectedUpdatedAt: string,
  ): Promise<DraftSaveApiResult>;
  publish(pageKey: string, expectedUpdatedAt: string): Promise<PublishApiResult>;
  unpublish(pageKey: string, expectedUpdatedAt: string): Promise<UnpublishApiResult>;
  restore(pageKey: string, revision: number, expectedUpdatedAt: string): Promise<RestoreApiResult>;
  revalidate?: (pageKey: string) => Promise<{ ok: true; key: string }>;
}

export interface ControllerOptions {
  pageKey: string;
  initialDto: ContentPageReadDto;
  capabilities: LifecycleCapabilities;
  readOnly: boolean;
  api: ContentLifecycleApi;
  confirm: (message: string) => boolean;
  onStateChange: (state: EditorLifecycleState) => void;
  onResetKey: () => void;
}

export function toClientError(error: unknown): ContentApiClientError {
  return error instanceof ContentApiClientError
    ? error
    : new ContentApiClientError('CONTENT_NETWORK_ERROR', 'The request failed.', 0);
}

export interface ReconcileContext {
  pageKey: string;
  api: ContentLifecycleApi;
  isAlive: () => boolean;
  commitState: (next: EditorLifecycleState) => void;
  onResetKey: () => void;
  onRevisionsLocked: () => void;
  setPendingRecovery: (token: string | null, replaceCurrent: boolean) => void;
}

export async function runPostCommitReconcile(
  ctx: ReconcileContext,
  committedState: EditorLifecycleState,
  committedToken: string,
  replaceCurrent: boolean,
  successNotice: string,
  failureNotice: string,
): Promise<void> {
  try {
    const dto = await ctx.api.getContent(ctx.pageKey, true);
    if (!ctx.isAlive()) return;
    ctx.onRevisionsLocked();
    if (dto.updatedAt !== committedToken) {
      ctx.setPendingRecovery(null, false);
      ctx.commitState(
        applyReconciliationConflict(
          committedState,
          committedToken,
          'Your change was committed, but a newer server version was detected during refresh. Review your local edits, then reload the saved version explicitly.',
        ),
      );
      return;
    }
    ctx.setPendingRecovery(null, false);
    ctx.commitState(applyRefresh(committedState, dto, { replaceCurrent, notice: successNotice }));
    if (replaceCurrent) ctx.onResetKey();
  } catch {
    if (!ctx.isAlive()) return;
    ctx.setPendingRecovery(committedToken, replaceCurrent);
    ctx.commitState(applyCommittedRefreshFailure(committedState, failureNotice));
  }
}

export async function runRetryRefresh(
  ctx: ReconcileContext,
  getState: () => EditorLifecycleState,
  pendingToken: string | null,
  replaceOnRefresh: boolean,
): Promise<void> {
  try {
    const dto = await ctx.api.getContent(ctx.pageKey, true);
    if (!ctx.isAlive()) return;
    ctx.onRevisionsLocked();
    if (pendingToken && dto.updatedAt !== pendingToken) {
      ctx.setPendingRecovery(null, false);
      ctx.commitState(
        applyReconciliationConflict(
          getState(),
          pendingToken,
          'A newer server version was found during refresh. Review your local edits, then reload the saved version explicitly.',
        ),
      );
      return;
    }
    ctx.setPendingRecovery(null, false);
    ctx.commitState(
      applyRefresh(getState(), dto, {
        replaceCurrent: replaceOnRefresh,
        notice: 'Editor refreshed from the saved content.',
      }),
    );
    if (replaceOnRefresh) ctx.onResetKey();
  } catch {
    if (!ctx.isAlive()) return;
    ctx.commitState(
      applyCommittedRefreshFailure(
        getState(),
        'Refreshing the saved content failed. Retry the refresh before saving again.',
      ),
    );
  }
}

export async function runReloadSaved(
  ctx: ReconcileContext,
  getState: () => EditorLifecycleState,
): Promise<void> {
  try {
    const dto = await ctx.api.getContent(ctx.pageKey, true);
    if (!ctx.isAlive()) return;
    ctx.onRevisionsLocked();
    ctx.setPendingRecovery(null, false);
    ctx.commitState(
      applyRefresh(getState(), dto, { replaceCurrent: true, notice: 'Saved version reloaded.' }),
    );
    ctx.onResetKey();
  } catch (error) {
    if (!ctx.isAlive()) return;
    ctx.commitState({
      ...applyOperationError(getState(), toClientError(error)),
      conflict: true,
      notice: 'Could not reload the saved version. Your local edits are preserved.',
    });
  }
}
