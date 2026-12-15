/**
 * CMS03-C2 restoration repository tests — real implementation against a
 * mocked transaction client. NOT PostgreSQL integration tests.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import type { DraftAuditCreateArgs } from '@/server/admin/content/content-draft-repository';
import { VersionConflictError } from '@/server/admin/content/content-draft-errors';
import { ArchivedPageError } from '@/server/admin/content/content-publish-errors';
import { InvalidContentError } from '@/server/admin/content/content-read-errors';
import { RevisionNotFoundError } from '@/server/admin/content/content-state-errors';
import {
  RESTORE_INPUT,
  stateRepositoryStub,
  validRevision,
} from './content-state-repository-fixtures.ts';
import { validDocument } from './robotics-content-fixtures.ts';

const TOKEN = new Date('2026-01-01T00:00:00.000Z');

describe('revision restoration', () => {
  it('restores a historical snapshot into draft only', async () => {
    const historical = validDocument();
    historical.hero.heading = 'Restored historical heading.';
    const stub = stateRepositoryStub({ revisions: [validRevision({ content: historical })] });
    const publishedBefore = stub.page.publishedContent;
    const result = await stub.restoreRepository.restore(RESTORE_INPUT);

    assert.strictEqual(result.revision, 1);
    assert.strictEqual(result.status, 'PUBLISHED');
    assert.deepStrictEqual(stub.page.draftContent, historical);
    assert.strictEqual(stub.page.publishedContent, publishedBefore);
    assert.strictEqual(stub.page.publishedAt?.toISOString(), '2025-12-31T00:00:00.000Z');
    assert.strictEqual(stub.page.status, 'PUBLISHED');
    assert.strictEqual(stub.revisions.length, 1);
    assert.ok(!stub.sql().some((sql) => sql.includes('INSERT INTO "ContentPageRevision"')));
  });

  it('restores into a DRAFT page without changing status', async () => {
    const stub = stateRepositoryStub({
      page: { status: 'DRAFT', publishedContent: null, publishedAt: null },
    });
    const result = await stub.restoreRepository.restore(RESTORE_INPUT);
    assert.strictEqual(result.status, 'DRAFT');
    assert.strictEqual(result.publishedAt, null);
    assert.strictEqual(stub.page.status, 'DRAFT');
  });

  it('rejects missing and cross-page revisions', async () => {
    const missing = stateRepositoryStub({ revisions: [] });
    await assert.rejects(missing.restoreRepository.restore(RESTORE_INPUT), RevisionNotFoundError);

    const crossPage = stateRepositoryStub({ revisions: [validRevision({ pageId: 'other-page' })] });
    await assert.rejects(crossPage.restoreRepository.restore(RESTORE_INPUT), RevisionNotFoundError);
  });

  it('rejects unsupported and invalid revision documents', async () => {
    const wrongVersion = stateRepositoryStub({
      revisions: [validRevision({ content: { ...validDocument(), schemaVersion: 99 } })],
    });
    await assert.rejects(
      wrongVersion.restoreRepository.restore(RESTORE_INPUT),
      InvalidContentError,
    );

    const invalid = stateRepositoryStub({
      revisions: [validRevision({ content: { schemaVersion: 1 } })],
    });
    await assert.rejects(invalid.restoreRepository.restore(RESTORE_INPUT), InvalidContentError);
    assert.strictEqual(invalid.updateValues.length, 0);
  });

  it('rejects archived pages', async () => {
    const stub = stateRepositoryStub({ page: { status: 'ARCHIVED' } });
    await assert.rejects(stub.restoreRepository.restore(RESTORE_INPUT), ArchivedPageError);
  });
});

describe('restoration concurrency', () => {
  it('rejects a stale token', async () => {
    const stub = stateRepositoryStub();
    await assert.rejects(
      stub.restoreRepository.restore({
        ...RESTORE_INPUT,
        expectedUpdatedAt: '2025-01-01T00:00:00.000Z',
      }),
      VersionConflictError,
    );
    assert.strictEqual(stub.updateValues.length, 0);
  });

  it('advances the token on same-ms and backward clocks', async () => {
    const same = stateRepositoryStub();
    await same.restoreRepository.restore({ ...RESTORE_INPUT, now: new Date(TOKEN) });
    assert.ok((same.updateValues[1] as Date).getTime() > TOKEN.getTime());

    const backward = stateRepositoryStub();
    await backward.restoreRepository.restore({
      ...RESTORE_INPUT,
      now: new Date(TOKEN.getTime() - 120_000),
    });
    assert.ok((backward.updateValues[1] as Date).getTime() > TOKEN.getTime());
  });

  it('prevents two simultaneous restorations from both winning', async () => {
    const stub = stateRepositoryStub();
    await stub.restoreRepository.restore(RESTORE_INPUT);
    await assert.rejects(stub.restoreRepository.restore(RESTORE_INPUT), VersionConflictError);
    assert.strictEqual(stub.auditCreates.length, 1);
  });
});

describe('restoration audit and rollback', () => {
  it('records the restored revision in after metadata without document content', async () => {
    const stub = stateRepositoryStub();
    await stub.restoreRepository.restore(RESTORE_INPUT);
    assert.strictEqual(stub.auditCreates.length, 1);
    const audit = stub.auditCreates[0].data;
    assert.strictEqual(audit.action, 'CONTENT_REVISION_RESTORED_TO_DRAFT');
    const after = audit.after as { restoredRevision?: number };
    assert.strictEqual(after.restoredRevision, 1);
    assert.strictEqual(audit.actorId, 'admin-1');
    assert.strictEqual(audit.entityType, 'ContentPage');
    assert.ok(!JSON.stringify(audit).includes('Restored historical heading'));
  });

  it('sends no top-level revision field to auditLog.create()', async () => {
    const stub = stateRepositoryStub({ revisions: [validRevision({ revision: 7 })] });
    await stub.restoreRepository.restore({ ...RESTORE_INPUT, revision: 7 });
    const audit = stub.auditCreates[0].data as Record<string, unknown>;
    assert.ok(!('revision' in audit), 'top-level revision is not a generated AuditLog field');
    assert.strictEqual((audit.after as { restoredRevision: number }).restoredRevision, 7);
  });

  it('has the AuditLog stub reject unsupported top-level fields', async () => {
    const stub = stateRepositoryStub();
    await stub.restoreRepository.restore(RESTORE_INPUT);
    const tx = stub.txInstances[0];
    const invalid = {
      data: { ...stub.auditCreates[0].data, revision: 1 },
    } as unknown as DraftAuditCreateArgs;
    assert.throws(() => tx.auditLog.create(invalid), /Unsupported AuditLog field\(s\): revision/);
    assert.strictEqual(stub.auditCreates.length, 1);
  });

  it('preserves the published snapshot and historical revisions', async () => {
    const historical = validDocument();
    historical.hero.heading = 'Restored historical heading.';
    const revisions = [
      validRevision({ revision: 1, content: validDocument() }),
      validRevision({ revision: 2, content: historical }),
    ];
    const revisionsBefore = structuredClone(revisions);
    const stub = stateRepositoryStub({ revisions });
    const publishedBefore = structuredClone(stub.page.publishedContent);
    await stub.restoreRepository.restore({ ...RESTORE_INPUT, revision: 2 });
    assert.deepStrictEqual(stub.page.draftContent, historical);
    assert.deepStrictEqual(stub.page.publishedContent, publishedBefore);
    assert.strictEqual(stub.page.status, 'PUBLISHED');
    assert.deepStrictEqual(stub.revisions, revisionsBefore);
    assert.ok(!stub.sql().some((sql) => sql.includes('INSERT INTO "ContentPageRevision"')));
    assert.ok(!stub.sql().some((sql) => sql.includes('UPDATE "ContentPageRevision"')));
  });

  it('rolls back the whole restoration when the audit write fails', async () => {
    const historical = validDocument();
    historical.hero.heading = 'Restored historical heading.';
    const revisions = [validRevision({ content: historical })];
    const draftBefore = structuredClone(validDocument());
    const publishedBefore = structuredClone(validDocument());
    const stub = stateRepositoryStub({ revisions, auditError: new Error('audit failed') });
    await assert.rejects(stub.restoreRepository.restore(RESTORE_INPUT));
    assert.deepStrictEqual(stub.page.draftContent, draftBefore);
    assert.deepStrictEqual(stub.page.publishedContent, publishedBefore);
    assert.strictEqual(stub.page.publishedAt?.toISOString(), '2025-12-31T00:00:00.000Z');
    assert.strictEqual(stub.page.updatedAt.toISOString(), '2026-01-01T00:00:00.000Z');
    assert.deepStrictEqual(stub.revisions, revisions);
    assert.strictEqual(stub.auditCreates.length, 0);
  });
});
