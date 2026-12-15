/**
 * tests/content-draft-repository.test.ts — CMS03-B2-R repository-level tests.
 *
 * These exercise the REAL persistence implementation against a faithful
 * transaction-client stub. They are NOT PostgreSQL integration tests: no real
 * transaction, constraint, or database error is executed here.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { Prisma } from '@/lib/generated/prisma/client';
import {
  DatabaseFailureError,
  VersionConflictError,
} from '@/server/admin/content/content-draft-errors';
import {
  ContentStoreUnavailableError,
  InvalidContentError,
} from '@/server/admin/content/content-read-errors';
import {
  draftCommand,
  publishedStubPage,
  repositoryStub,
} from './content-draft-repository-fixtures.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

describe('initial INSERT', () => {
  it('supplies an explicit generated id for the TEXT primary key', async () => {
    const stub = repositoryStub();
    await stub.repository.saveDraft(draftCommand());
    const insertSql = stub.sql().find((sql) => sql.includes('INSERT INTO "ContentPage"')) ?? '';
    assert.ok(insertSql.includes('"id"'), 'INSERT must name the id column');
    assert.match(String(stub.insertValues[0]), UUID);
    assert.strictEqual(stub.page()?.id, stub.insertValues[0]);
  });

  it('writes the audit row through the same transaction delegate', async () => {
    const stub = repositoryStub();
    await stub.repository.saveDraft(draftCommand());
    assert.strictEqual(stub.auditCreates.length, 1);
    const entry = stub.auditCreates[0];
    assert.strictEqual(entry.tx, stub.txInstances[0]);
    assert.strictEqual(entry.args.data.action, 'CONTENT_DRAFT_CREATED');
    assert.strictEqual(entry.args.data.actorId, 'admin-1');
    assert.strictEqual(entry.args.data.actorRole, 'CONTENT_ADMIN');
    assert.strictEqual(entry.args.data.entityType, 'ContentPage');
    assert.ok(!JSON.stringify(entry.args.data).includes('CleanBot'));
  });
});

describe('concurrency token integrity', () => {
  it('advances the token within the same millisecond', async () => {
    const page = publishedStubPage();
    const before = page.updatedAt.getTime();
    const stub = repositoryStub({ page });
    await stub.repository.saveDraft(
      draftCommand({
        expectedUpdatedAt: new Date(before).toISOString(),
        now: new Date(before),
      }),
    );
    assert.ok((stub.updateValues[1] as Date).getTime() > before);
  });

  it('advances the token when the application clock moves backward', async () => {
    const page = publishedStubPage();
    const before = page.updatedAt.getTime();
    const stub = repositoryStub({ page });
    await stub.repository.saveDraft(
      draftCommand({
        expectedUpdatedAt: new Date(before).toISOString(),
        now: new Date(before - 100_000),
      }),
    );
    assert.ok((stub.updateValues[1] as Date).getTime() > before);
  });

  it('rejects a stale token atomically', async () => {
    const page = publishedStubPage();
    const stub = repositoryStub({ page });
    await assert.rejects(
      stub.repository.saveDraft(
        draftCommand({
          expectedUpdatedAt: '2025-12-30T00:00:00.000Z',
        }),
      ),
      VersionConflictError,
    );
    assert.strictEqual(stub.updateValues.length, 0);
    assert.strictEqual(stub.auditCreates.length, 0);
  });
});

describe('stored document and published-data safety', () => {
  it('rejects an unsupported stored schema version before updating', async () => {
    const page = publishedStubPage({ schemaVersion: 2 });
    const stub = repositoryStub({ page });
    await assert.rejects(
      stub.repository.saveDraft(
        draftCommand({
          expectedUpdatedAt: page.updatedAt.toISOString(),
        }),
      ),
      InvalidContentError,
    );
    assert.strictEqual(stub.updateValues.length, 0);
    assert.strictEqual(stub.auditCreates.length, 0);
  });

  it('never mutates published content or revision history', async () => {
    const page = publishedStubPage();
    const stub = repositoryStub({ page });
    await stub.repository.saveDraft(
      draftCommand({
        expectedUpdatedAt: page.updatedAt.toISOString(),
      }),
    );
    assert.deepStrictEqual(stub.page()?.publishedContent, page.publishedContent);
    assert.deepStrictEqual(stub.page()?.publishedAt, page.publishedAt);
    const updateSql = stub.sql().find((sql) => sql.includes('UPDATE "ContentPage"')) ?? '';
    assert.ok(!updateSql.includes('"publishedContent"'));
    assert.ok(!stub.sql().some((sql) => sql.includes('"ContentPageRevision"')));
  });
});

describe('error translation and transaction failure', () => {
  it('translates wrapped Prisma raw and transaction errors', async () => {
    const missingTable = repositoryStub({
      transactionError: new Prisma.PrismaClientKnownRequestError('raw failed', {
        code: 'P2010',
        clientVersion: '7.8.0',
        meta: { code: '42P01' },
      }),
    });
    await assert.rejects(
      missingTable.repository.saveDraft(draftCommand()),
      ContentStoreUnavailableError,
    );

    const conflict = repositoryStub({
      transactionError: new Prisma.PrismaClientKnownRequestError('tx failed', {
        code: 'P2034',
        clientVersion: '7.8.0',
        meta: { code: '40001' },
      }),
    });
    await assert.rejects(conflict.repository.saveDraft(draftCommand()), VersionConflictError);
  });

  it('propagates an unexpected transaction failure as a typed generic error', async () => {
    const page = publishedStubPage();
    const stub = repositoryStub({
      page,
      transactionError: new Error('connection lost'),
    });
    await assert.rejects(
      stub.repository.saveDraft(draftCommand({ expectedUpdatedAt: page.updatedAt.toISOString() })),
      DatabaseFailureError,
    );
    assert.strictEqual(stub.auditCreates.length, 0);
  });
});
