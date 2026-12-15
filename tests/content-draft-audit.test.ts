/**
 * tests/content-draft-audit.test.ts — CMS03-B2 audit summary and atomic-failure
 * contract, simulated with a dependency-injected repository (no DB).
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { DatabaseFailureError } from '@/server/admin/content/content-draft-errors';
import {
  CREATE_INPUT,
  UPDATE_INPUT,
  fakeRepository,
  publishedPage,
  saveWith,
} from './content-draft-fixtures.ts';

describe('audit logging', () => {
  it('audits a creation without recording content or credentials', async () => {
    const store = fakeRepository(null);
    await saveWith(store)(CREATE_INPUT);
    assert.strictEqual(store.audits.length, 1);
    const [entry] = store.audits;
    assert.strictEqual(entry.action, 'CONTENT_DRAFT_CREATED');
    assert.strictEqual(entry.actorId, 'admin-1');
    assert.strictEqual(entry.actorRole, 'CONTENT_ADMIN');
    assert.strictEqual(entry.entityType, 'ContentPage');
    assert.strictEqual(entry.entityId, 'robotics');
    assert.ok(!JSON.stringify(entry.after).includes('CleanBot'));
    assert.ok(!('draftContent' in (entry.after as object)));
  });

  it('audits an update with a safe before/after summary', async () => {
    const store = fakeRepository(publishedPage());
    await saveWith(store)(UPDATE_INPUT);
    assert.strictEqual(store.audits.length, 1);
    assert.strictEqual(store.audits[0].action, 'CONTENT_DRAFT_UPDATED');
    assert.ok(!('draftContent' in (store.audits[0].before as object)));
    assert.ok(!('draftContent' in (store.audits[0].after as object)));
  });
});

describe('atomic failure behavior (simulated)', () => {
  it('propagates a failed audit write with no partial draft change', async () => {
    const store = fakeRepository(publishedPage(), { failAudit: true });
    await assert.rejects(saveWith(store)(UPDATE_INPUT), DatabaseFailureError);
    assert.strictEqual(store.page()?.updatedAt, publishedPage().updatedAt);
    assert.strictEqual(store.audits.length, 0);
  });

  it('does not write an audit row when the version check fails', async () => {
    const store = fakeRepository(publishedPage('2026-01-05T00:00:00.000Z'));
    await assert.rejects(saveWith(store)(UPDATE_INPUT));
    assert.strictEqual(store.audits.length, 0);
  });
});
