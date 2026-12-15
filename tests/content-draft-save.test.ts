/**
 * tests/content-draft-save.test.ts — CMS03-B2 authorization, validation and
 * concurrency contract. Database-free; see content-draft-fixtures.ts.
 *
 * Run:
 *   node --import ./tests/helpers/register-hooks.mjs \
 *        --disable-warning=MODULE_TYPELESS_PACKAGE_JSON \
 *        --test tests/content-draft-save.test.ts
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { AuthorizationError } from '@/server/auth/errors';
import { VersionConflictError } from '@/server/admin/content/content-draft-errors';
import {
  InvalidContentError,
  UnsupportedPageKeyError,
} from '@/server/admin/content/content-read-errors';
import { validDocument } from './robotics-content-fixtures.ts';
import {
  CREATE_INPUT,
  UPDATE_INPUT,
  fakeRepository,
  publishedPage,
  saveWith,
} from './content-draft-fixtures.ts';

describe('authorization', () => {
  for (const role of ['SUPER_ADMIN', 'CONTENT_ADMIN'] as const) {
    it(`${role} can save a draft`, async () => {
      const store = fakeRepository(null);
      const result = await saveWith(store, role)(CREATE_INPUT);
      assert.strictEqual(result.outcome, 'created');
      assert.strictEqual(store.saveCalls(), 1);
    });
  }

  for (const role of ['SUPPORT_ADMIN', 'SALES_ADMIN'] as const) {
    it(`${role} is denied before the repository is touched`, async () => {
      const store = fakeRepository(null);
      await assert.rejects(saveWith(store, role)(CREATE_INPUT), AuthorizationError);
      assert.strictEqual(store.saveCalls(), 0);
    });
  }
});

describe('draft creation and update', () => {
  it('creates an initial DRAFT row', async () => {
    const store = fakeRepository(null);
    const result = await saveWith(store)(CREATE_INPUT);
    assert.strictEqual(result.outcome, 'created');
    assert.strictEqual(store.page()?.status, 'DRAFT');
    assert.deepStrictEqual(store.page()?.draftContent, validDocument());
  });

  it('updates an existing draft without touching published content', async () => {
    const store = fakeRepository(publishedPage());
    const result = await saveWith(store)(UPDATE_INPUT);
    assert.strictEqual(result.outcome, 'updated');
    assert.deepStrictEqual(store.page()?.publishedContent, validDocument());
    assert.strictEqual(store.page()?.publishedAt, '2025-12-31T00:00:00.000Z');
    assert.strictEqual(store.page()?.status, 'PUBLISHED');
  });

  it('never passes publishing fields or revision commands to the repository', async () => {
    const store = fakeRepository(publishedPage());
    await saveWith(store)(UPDATE_INPUT);
    const command = store.lastCommand() as object;
    for (const forbidden of [
      'status',
      'publishedContent',
      'publishedAt',
      'revision',
      'revisions',
    ]) {
      assert.ok(!(forbidden in command), `Draft command must not contain ${forbidden}`);
    }
  });
});

describe('input validation', () => {
  it('rejects an unsupported page key', async () => {
    const store = fakeRepository(null);
    await assert.rejects(
      saveWith(store)({ ...CREATE_INPUT, key: '../secret' }),
      UnsupportedPageKeyError,
    );
    assert.strictEqual(store.saveCalls(), 0);
  });

  it('rejects an invalid document', async () => {
    const store = fakeRepository(null);
    await assert.rejects(
      saveWith(store)({ key: 'robotics', document: { schemaVersion: 1 } }),
      InvalidContentError,
    );
  });

  it('rejects an unsupported document schemaVersion', async () => {
    const store = fakeRepository(null);
    await assert.rejects(
      saveWith(store)({ key: 'robotics', document: { ...validDocument(), schemaVersion: 99 } }),
      InvalidContentError,
    );
  });

  it('rejects unknown request fields', async () => {
    const store = fakeRepository(null);
    await assert.rejects(
      saveWith(store)({ ...CREATE_INPUT, status: 'PUBLISHED' }),
      InvalidContentError,
    );
  });

  it('rejects a malformed concurrency token', async () => {
    const store = fakeRepository(publishedPage());
    await assert.rejects(
      saveWith(store)({ ...UPDATE_INPUT, expectedUpdatedAt: 'yesterday' }),
      InvalidContentError,
    );
  });
});

describe('optimistic concurrency', () => {
  it('rejects a stale update', async () => {
    const store = fakeRepository(publishedPage('2026-01-05T00:00:00.000Z'));
    await assert.rejects(saveWith(store)(UPDATE_INPUT), VersionConflictError);
    assert.deepStrictEqual(store.page()?.draftContent, validDocument());
  });

  it('rejects a concurrent initial creation via the unique key', async () => {
    const store = fakeRepository(null, { concurrentCreate: true });
    await assert.rejects(saveWith(store)(CREATE_INPUT), VersionConflictError);
    assert.strictEqual(store.page(), null);
    assert.strictEqual(store.audits.length, 0);
  });
});
