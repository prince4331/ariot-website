/** CMS04-C lifecycle operations model tests (pure, no network/React). */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { ContentApiClientError } from '@/components/admin/content/content-api-client';
import {
  applyCommittedRefreshFailure,
  applyOperationError,
  applyPublishSuccess,
  applyRefresh,
  applySaveSuccess,
  applyUnpublishSuccess,
  beginOperation,
  canPublishNow,
  canRestoreNow,
  canSave,
  canUnpublishNow,
  createEditorLifecycleState,
  discardToBaseline,
  editSection,
  isDirty,
  type OperationContext,
} from '@/components/admin/content/content-editor-operations';
import { cloneDocument } from '@/components/admin/content/content-editor-state';
import { PERMISSIONS, ROLE_PERMISSION_SETS } from '@/server/auth/permission-catalog';
import { deriveContentCapabilities } from '@/components/admin/content/content-capabilities';
import { validDocument } from './robotics-content-fixtures.ts';

const TOKEN = '2026-01-01T00:00:00.000Z';
const NEXT = '2026-02-01T00:00:00.000Z';

function ctxFor(
  granted: readonly string[],
  opts: { valid?: boolean; readOnly?: boolean } = {},
): OperationContext {
  const caps = deriveContentCapabilities(granted);
  return {
    capabilities: {
      canWrite: caps.canWrite,
      canPublish: caps.canPublish,
      canUnpublish: caps.canUnpublish,
      canRestore: caps.canRestore,
    },
    valid: opts.valid ?? true,
    readOnly: opts.readOnly ?? false,
  };
}

const SUPER = ctxFor(ROLE_PERMISSION_SETS.SUPER_ADMIN);
const CONTENT = ctxFor(ROLE_PERMISSION_SETS.CONTENT_ADMIN);

function freshState(status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED' = 'DRAFT') {
  return createEditorLifecycleState({
    draft: validDocument(),
    published: status === 'DRAFT' ? null : validDocument(),
    status,
    publishedAt: status === 'DRAFT' ? null : TOKEN,
    updatedAt: TOKEN,
  });
}

function editedState() {
  const state = freshState();
  return editSection(state, 'hero', {
    ...state.current.hero,
    heading: 'Edited heading for ops test',
  });
}

describe('availability gates', () => {
  it('save requires writer, valid doc, and no in-flight operation', () => {
    assert.equal(canSave(editedState(), SUPER), true);
    assert.equal(canSave(freshState(), SUPER), true);
    assert.equal(canSave(editedState(), { ...SUPER, valid: false }), false);
    assert.equal(canSave(editedState(), { ...SUPER, readOnly: true }), false);
    assert.equal(canSave(editedState(), ctxFor([PERMISSIONS.content.read])), false);
    assert.equal(canSave(freshState('ARCHIVED'), SUPER), false);
  });

  it('publish is blocked while dirty, without permission, or archived', () => {
    assert.equal(canPublishNow(freshState(), SUPER), true);
    assert.equal(canPublishNow(editedState(), SUPER), false);
    assert.equal(canPublishNow(freshState(), CONTENT), false);
    assert.equal(canPublishNow(freshState('ARCHIVED'), SUPER), false);
  });

  it('unpublish requires PUBLISHED, permission, and a clean document', () => {
    assert.equal(canUnpublishNow(freshState('PUBLISHED'), SUPER), true);
    assert.equal(canUnpublishNow(freshState('DRAFT'), SUPER), false);
    assert.equal(canUnpublishNow(freshState('PUBLISHED'), CONTENT), false);
    const dirtyPub = editSection(freshState('PUBLISHED'), 'seo', {
      ...freshState('PUBLISHED').current.seo,
      title: 'Changed SEO title for test',
    });
    assert.equal(canUnpublishNow(dirtyPub, SUPER), false);
  });

  it('restore requires BOTH write and publish, and discard confirmation when dirty', () => {
    const writeOnly = ctxFor([PERMISSIONS.content.read, PERMISSIONS.content.write]);
    const publishOnly = ctxFor([PERMISSIONS.content.read, PERMISSIONS.content.publish]);
    assert.equal(canRestoreNow(freshState(), SUPER), true);
    assert.equal(canRestoreNow(freshState(), writeOnly), false);
    assert.equal(canRestoreNow(freshState(), publishOnly), false);
    assert.equal(canRestoreNow(editedState(), SUPER), false);
    assert.equal(canRestoreNow(editedState(), { ...SUPER, discardConfirmed: true }), true);
  });

  it('duplicate submissions are prevented while an operation is in flight', () => {
    const begun = beginOperation(editedState(), 'save', SUPER);
    assert.ok(begun);
    if (!begun) return;
    assert.equal(beginOperation(begun, 'save', SUPER), null);
    assert.equal(beginOperation(begun, 'publish', SUPER), null);
  });
});

describe('save reconciliation', () => {
  it('success updates baseline + token; later edits stay dirty; reset uses latest baseline', () => {
    let state = editedState();
    const submittedCurrent = state.current;
    const begun = beginOperation(state, 'save', SUPER);
    assert.ok(begun);
    if (!begun) return;
    // Edit made after submission began (model-level; UI locks fields).
    const duringPending = editSection(begun, 'seo', {
      ...begun.current.seo,
      title: 'Edited during save pending',
    });
    const canonical = cloneDocument(submittedCurrent);
    state = applySaveSuccess(duringPending, canonical, NEXT);
    assert.equal(state.token, NEXT);
    assert.deepEqual(state.baseline, canonical);
    assert.equal(isDirty(state), true);
    // Reset now restores the NEW baseline (latest saved), not page-load doc.
    const reset = discardToBaseline(state);
    assert.deepEqual(reset.current, canonical);
    assert.equal(isDirty(reset), false);
  });

  it('clean save clears dirty state exactly', () => {
    const begun = beginOperation(editedState(), 'save', SUPER);
    assert.ok(begun);
    if (!begun) return;
    const after = applySaveSuccess(begun, cloneDocument(begun.current), NEXT);
    assert.equal(isDirty(after), false);
    assert.equal(after.operation, null);
  });
});

describe('conflict and failure handling', () => {
  it('version conflict preserves local edits and baseline, no token change', () => {
    const begun = beginOperation(editedState(), 'save', SUPER);
    assert.ok(begun);
    if (!begun) return;
    const before = cloneDocument(begun.current);
    const after = applyOperationError(
      begun,
      new ContentApiClientError('CONTENT_VERSION_CONFLICT', 'updated elsewhere', 409),
    );
    assert.equal(after.conflict, true);
    assert.equal(after.operation, null);
    assert.equal(after.token, TOKEN);
    assert.deepEqual(after.current, before);
    assert.ok(after.notice?.includes('preserved'));
  });

  it('invalid-media errors become actionable without discarding edits', () => {
    const begun = beginOperation(freshState(), 'publish', SUPER);
    assert.ok(begun);
    if (!begun) return;
    const after = applyOperationError(
      begun,
      new ContentApiClientError(
        'CONTENT_MEDIA_INVALID',
        'A referenced image is not available for publication.',
        422,
      ),
    );
    assert.equal(after.conflict, false);
    assert.ok(after.error?.message.includes('raster'));
    assert.equal(after.status, 'DRAFT');
  });

  it('committed mutation + failed refresh blocks further mutations until refresh', () => {
    const begun = beginOperation(freshState(), 'publish', SUPER);
    assert.ok(begun);
    if (!begun) return;
    const published = applyPublishSuccess(begun, {
      publishedAt: NEXT,
      revision: 4,
      updatedAt: NEXT,
    });
    assert.equal(published.status, 'PUBLISHED');
    assert.equal(published.token, NEXT);
    const stuck = applyCommittedRefreshFailure(published, 'refresh failed');
    assert.equal(stuck.committedUnrefreshed, true);
    assert.equal(stuck.status, 'PUBLISHED');
    assert.equal(beginOperation(stuck, 'unpublish', SUPER), null);
    assert.equal(canSave(stuck, SUPER), false);
    // Successful explicit refresh unlocks:
    const refreshed = applyRefresh(
      stuck,
      {
        key: 'robotics',
        status: 'PUBLISHED',
        schemaVersion: 1,
        draft: validDocument(),
        published: validDocument(),
        publishedAt: NEXT,
        updatedAt: NEXT,
        revisions: [{ revision: 4, publishedAt: NEXT, publishedBy: null }],
      },
      { replaceCurrent: false },
    );
    assert.equal(refreshed.committedUnrefreshed, false);
    assert.equal(refreshed.revisions?.[0]?.revision, 4);
  });
});

describe('publish/unpublish/restore reconciliation', () => {
  it('unpublish success returns to DRAFT with null publishedAt and new token', () => {
    const begun = beginOperation(freshState('PUBLISHED'), 'unpublish', SUPER);
    assert.ok(begun);
    if (!begun) return;
    const after = applyUnpublishSuccess(begun, { updatedAt: NEXT });
    assert.equal(after.status, 'DRAFT');
    assert.equal(after.publishedAt, null);
    assert.equal(after.token, NEXT);
  });

  it('restore refresh replaces draft baseline+current but preserves published state', () => {
    const restoredDraft = validDocument();
    restoredDraft.hero.heading = 'Restored historical heading';
    const begun = beginOperation(freshState('PUBLISHED'), 'restore', SUPER);
    assert.ok(begun);
    if (!begun) return;
    const after = applyRefresh(
      begun,
      {
        key: 'robotics',
        status: 'PUBLISHED',
        schemaVersion: 1,
        draft: restoredDraft,
        published: validDocument(),
        publishedAt: TOKEN,
        updatedAt: NEXT,
      },
      { replaceCurrent: true },
    );
    assert.equal(after.current.hero.heading, 'Restored historical heading');
    assert.equal(after.status, 'PUBLISHED');
    assert.equal(after.publishedAt, TOKEN);
    assert.equal(isDirty(after), false);
    assert.equal(after.token, NEXT);
  });

  it('initial state clones the DTO so later edits never mutate it', () => {
    const draft = validDocument();
    const state = createEditorLifecycleState({
      draft,
      published: null,
      status: 'DRAFT',
      publishedAt: null,
      updatedAt: TOKEN,
    });
    const edited = editSection(state, 'hero', {
      ...state.current.hero,
      heading: 'Mutated heading check',
    });
    assert.notEqual(draft.hero.heading, 'Mutated heading check');
    assert.equal(edited.current.hero.heading, 'Mutated heading check');
  });

  it('CONTENT_ADMIN capabilities never include publish/unpublish/restore', () => {
    const caps = deriveContentCapabilities(ROLE_PERMISSION_SETS.CONTENT_ADMIN);
    assert.equal(caps.canPublish, false);
    assert.equal(caps.canUnpublish, false);
    assert.equal(caps.canRestore, false);
    assert.equal(canPublishNow(freshState(), CONTENT), false);
  });
});
