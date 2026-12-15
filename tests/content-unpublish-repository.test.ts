/**
 * CMS03-C2 unpublish repository tests — real implementation against a mocked
 * transaction client. NOT PostgreSQL integration tests.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { VersionConflictError } from '@/server/admin/content/content-draft-errors';
import { ArchivedPageError } from '@/server/admin/content/content-publish-errors';
import {
  ContentPageNotFoundError,
  ContentStoreUnavailableError,
  InvalidContentError,
} from '@/server/admin/content/content-read-errors';
import { NotPublishedError } from '@/server/admin/content/content-state-errors';
import {
  UNPUBLISH_INPUT,
  stateRepositoryStub,
  validRevision,
} from './content-state-repository-fixtures.ts';
import { validDocument } from './robotics-content-fixtures.ts';

const TOKEN = new Date('2026-01-01T00:00:00.000Z');

describe('unpublish state transition', () => {
  it('publishes to DRAFT while preserving draft and revision history', async () => {
    const revisions = [validRevision()];
    const stub = stateRepositoryStub({ revisions });
    const draftBefore = stub.page.draftContent;
    const result = await stub.unpublishRepository.unpublish(UNPUBLISH_INPUT);
    assert.strictEqual(result.status, 'DRAFT');
    assert.strictEqual(result.publishedAt, null);
    assert.strictEqual(stub.page.status, 'DRAFT');
    assert.strictEqual(stub.page.publishedContent, null);
    assert.strictEqual(stub.page.publishedAt, null);
    assert.strictEqual(stub.page.draftContent, draftBefore);
    assert.strictEqual(stub.revisions.length, 1);
    assert.ok(!stub.sql().some((sql) => sql.includes('INSERT INTO "ContentPageRevision"')));
  });

  it('rejects a missing page', async () => {
    const stub = stateRepositoryStub({ missingPage: true });
    await assert.rejects(
      stub.unpublishRepository.unpublish(UNPUBLISH_INPUT),
      ContentPageNotFoundError,
    );
  });

  it('rejects already-unpublished and archived pages', async () => {
    const draft = stateRepositoryStub({ page: { status: 'DRAFT' } });
    await assert.rejects(draft.unpublishRepository.unpublish(UNPUBLISH_INPUT), NotPublishedError);
    const archived = stateRepositoryStub({ page: { status: 'ARCHIVED' } });
    await assert.rejects(
      archived.unpublishRepository.unpublish(UNPUBLISH_INPUT),
      ArchivedPageError,
    );
    assert.strictEqual(draft.updateValues.length, 0);
    assert.strictEqual(archived.updateValues.length, 0);
  });

  it('rejects an unsupported stored schema version', async () => {
    const stub = stateRepositoryStub({ page: { schemaVersion: 2 } });
    await assert.rejects(stub.unpublishRepository.unpublish(UNPUBLISH_INPUT), InvalidContentError);
  });
});

describe('unpublish concurrency', () => {
  it('rejects a stale token', async () => {
    const stub = stateRepositoryStub();
    await assert.rejects(
      stub.unpublishRepository.unpublish({
        ...UNPUBLISH_INPUT,
        expectedUpdatedAt: '2025-01-01T00:00:00.000Z',
      }),
      VersionConflictError,
    );
    assert.strictEqual(stub.updateValues.length, 0);
    assert.strictEqual(stub.auditCreates.length, 0);
  });

  it('advances the token on same-ms and backward clocks', async () => {
    const same = stateRepositoryStub();
    await same.unpublishRepository.unpublish({ ...UNPUBLISH_INPUT, now: new Date(TOKEN) });
    assert.ok((same.updateValues[0] as Date).getTime() > TOKEN.getTime());

    const backward = stateRepositoryStub();
    await backward.unpublishRepository.unpublish({
      ...UNPUBLISH_INPUT,
      now: new Date(TOKEN.getTime() - 90_000),
    });
    assert.ok((backward.updateValues[0] as Date).getTime() > TOKEN.getTime());
  });
});

describe('unpublish audit and rollback', () => {
  it('audits safe before/after metadata in the same transaction', async () => {
    const stub = stateRepositoryStub();
    await stub.unpublishRepository.unpublish(UNPUBLISH_INPUT);
    assert.strictEqual(stub.auditCreates.length, 1);
    const audit = stub.auditCreates[0].data;
    assert.strictEqual(audit.action, 'CONTENT_PAGE_UNPUBLISHED');
    assert.strictEqual(audit.actorId, 'admin-1');
    assert.strictEqual(audit.actorRole, 'SUPER_ADMIN');
    assert.strictEqual(audit.entityType, 'ContentPage');
    assert.ok(!JSON.stringify(audit).includes(JSON.stringify(validDocument()).slice(0, 40)));
  });

  it('rolls back when the audit write fails', async () => {
    const stub = stateRepositoryStub({ auditError: new Error('audit failed') });
    await assert.rejects(stub.unpublishRepository.unpublish(UNPUBLISH_INPUT));
    assert.strictEqual(stub.page.status, 'PUBLISHED');
    assert.deepStrictEqual(stub.page.publishedContent, validDocument());
  });

  it('translates wrapped missing-table errors', async () => {
    const stub = stateRepositoryStub({
      transactionError: { code: 'P2010', meta: { code: '42P01' } },
    });
    await assert.rejects(
      stub.unpublishRepository.unpublish(UNPUBLISH_INPUT),
      ContentStoreUnavailableError,
    );
  });
});
