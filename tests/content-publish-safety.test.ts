/**
 * CMS03-C1 repository safety tests — validation failures, media policy,
 * wrapped Prisma errors, and simulated rollback. Mocked transaction only.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { Prisma } from '@/lib/generated/prisma/client';
import {
  DatabaseFailureError,
  VersionConflictError,
} from '@/server/admin/content/content-draft-errors';
import {
  ArchivedPageError,
  InvalidMediaReferenceError,
} from '@/server/admin/content/content-publish-errors';
import {
  ContentStoreUnavailableError,
  InvalidContentError,
} from '@/server/admin/content/content-read-errors';
import {
  publishCommand,
  publishRepositoryStub,
  validMediaRows,
} from './content-publish-repository-fixtures.ts';

function wrapped(code: string, meta?: Record<string, unknown>) {
  return new Prisma.PrismaClientKnownRequestError('wrapped failure', {
    code,
    clientVersion: '7.8.0',
    ...(meta ? { meta } : {}),
  });
}

describe('stored document validation', () => {
  it('rejects an archived page', async () => {
    const stub = publishRepositoryStub({ page: { status: 'ARCHIVED' } });
    await assert.rejects(stub.repository.publish(publishCommand()), ArchivedPageError);
    assert.strictEqual(stub.updateValues.length, 0);
  });

  it('rejects an unsupported stored schema version', async () => {
    const stub = publishRepositoryStub({ page: { schemaVersion: 2 } });
    await assert.rejects(stub.repository.publish(publishCommand()), InvalidContentError);
    assert.strictEqual(stub.revisions.length, 0);
  });

  it('rejects an invalid stored draft', async () => {
    const stub = publishRepositoryStub({ page: { draftContent: { schemaVersion: 1 } } });
    await assert.rejects(stub.repository.publish(publishCommand()), InvalidContentError);
    assert.strictEqual(stub.updateValues.length, 0);
  });
});

describe('media policy', () => {
  it('rejects a missing media-asset row', async () => {
    const rows = validMediaRows().filter((row) => row.id !== 'media_cleanbot_hero_01');
    const stub = publishRepositoryStub({ mediaRows: rows });
    await assert.rejects(stub.repository.publish(publishCommand()), InvalidMediaReferenceError);
  });

  it('rejects a private image', async () => {
    const rows = validMediaRows().map((row) =>
      row.id === 'media_cleanbot_hero_01' ? { ...row, isPublic: false } : row,
    );
    const stub = publishRepositoryStub({ mediaRows: rows });
    await assert.rejects(stub.repository.publish(publishCommand()), InvalidMediaReferenceError);
  });

  it('rejects a soft-deleted image', async () => {
    const rows = validMediaRows().map((row) =>
      row.id === 'media_cleanbot_hero_01' ? { ...row, deletedAt: new Date() } : row,
    );
    const stub = publishRepositoryStub({ mediaRows: rows });
    await assert.rejects(stub.repository.publish(publishCommand()), InvalidMediaReferenceError);
  });

  it('rejects a wrong-kind image', async () => {
    const rows = validMediaRows().map((row) =>
      row.id === 'media_cleanbot_hero_01' ? { ...row, kind: 'VIDEO' } : row,
    );
    const stub = publishRepositoryStub({ mediaRows: rows });
    await assert.rejects(stub.repository.publish(publishCommand()), InvalidMediaReferenceError);
  });

  it('rejects an unapproved uploaded mime type', async () => {
    const rows = validMediaRows().map((row) =>
      row.id === 'media_cleanbot_hero_01' ? { ...row, mime: 'text/plain' } : row,
    );
    const stub = publishRepositoryStub({ mediaRows: rows });
    await assert.rejects(stub.repository.publish(publishCommand()), InvalidMediaReferenceError);
  });

  it('publishes static images with no static MediaAsset row present', async () => {
    // Only an uploaded-image row exists; the static hero has no DB row.
    const stub = publishRepositoryStub({ mediaRows: validMediaRows() });
    const result = await stub.repository.publish(publishCommand());
    assert.strictEqual(result.revision, 1);
    assert.strictEqual(stub.auditCreates.length, 1);
  });

  it('rolls back when media validation fails', async () => {
    const stub = publishRepositoryStub({
      validateMedia: async () => {
        throw new InvalidMediaReferenceError();
      },
    });
    await assert.rejects(stub.repository.publish(publishCommand()), InvalidMediaReferenceError);
    assert.strictEqual(stub.revisions.length, 0);
    assert.strictEqual(stub.auditCreates.length, 0);
    assert.strictEqual(stub.page.status, 'DRAFT');
  });
});

describe('persistence failures', () => {
  it('translates wrapped missing-table and conflict errors', async () => {
    const missing = publishRepositoryStub({
      transactionError: wrapped('P2010', { code: '42P01' }),
    });
    await assert.rejects(
      missing.repository.publish(publishCommand()),
      ContentStoreUnavailableError,
    );

    const conflict = publishRepositoryStub({
      transactionError: wrapped('P2034', { code: '40001' }),
    });
    await assert.rejects(conflict.repository.publish(publishCommand()), VersionConflictError);
  });

  it('treats a revision unique violation as a version conflict', async () => {
    const stub = publishRepositoryStub({ revisionInsertError: wrapped('23505') });
    await assert.rejects(stub.repository.publish(publishCommand()), VersionConflictError);
    assert.strictEqual(stub.page.status, 'DRAFT');
  });

  it('propagates an unexpected transaction failure with simulated rollback', async () => {
    const stub = publishRepositoryStub({ transactionError: new Error('connection lost') });
    await assert.rejects(stub.repository.publish(publishCommand()), DatabaseFailureError);
    assert.strictEqual(stub.page.status, 'DRAFT');
  });

  it('rolls back when the audit write fails', async () => {
    const stub = publishRepositoryStub({ auditError: new Error('audit insert failed') });
    await assert.rejects(stub.repository.publish(publishCommand()), DatabaseFailureError);
    assert.strictEqual(stub.page.status, 'DRAFT');
    assert.strictEqual(stub.revisions.length, 0);
  });
});
