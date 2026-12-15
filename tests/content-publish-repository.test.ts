/**
 * CMS03-C1 repository tests — real publish implementation against a stubbed
 * transaction client. These are NOT PostgreSQL integration tests.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { VersionConflictError } from '@/server/admin/content/content-draft-errors';
import { publishCommand, publishRepositoryStub } from './content-publish-repository-fixtures.ts';
import { validDocument } from './robotics-content-fixtures.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

describe('first and subsequent publication', () => {
  it('publishes a validated draft as revision 1', async () => {
    const stub = publishRepositoryStub();
    const result = await stub.repository.publish(publishCommand());
    assert.strictEqual(result.revision, 1);
    assert.strictEqual(result.status, 'PUBLISHED');
    assert.strictEqual(result.publishedAt, '2026-02-01T00:00:00.000Z');
    assert.strictEqual(stub.page.status, 'PUBLISHED');
    assert.deepStrictEqual(stub.page.publishedContent, validDocument());
  });

  it('increments from the highest existing revision', async () => {
    const stub = publishRepositoryStub({ maxRevision: 4 });
    const result = await stub.repository.publish(publishCommand());
    assert.strictEqual(result.revision, 5);
    assert.strictEqual(stub.revisions.length, 1);
  });

  it('writes an immutable snapshot with an explicit generated id', async () => {
    const stub = publishRepositoryStub();
    await stub.repository.publish(publishCommand());
    assert.match(String(stub.insertValues[0]), UUID);
    assert.strictEqual(stub.insertValues[1], 'page-1');
    assert.strictEqual(stub.insertValues[2], 1);
    assert.deepStrictEqual(JSON.parse(String(stub.insertValues[3])), validDocument());
    assert.strictEqual(stub.insertValues[5], 'admin-1');
  });

  it('preserves draftContent on publish', async () => {
    const stub = publishRepositoryStub();
    const before = stub.page.draftContent;
    await stub.repository.publish(publishCommand());
    assert.strictEqual(stub.page.draftContent, before);
  });
});

describe('publish audit', () => {
  it('audits only safe summary metadata in the same transaction', async () => {
    const stub = publishRepositoryStub();
    await stub.repository.publish(publishCommand());
    assert.strictEqual(stub.auditCreates.length, 1);
    const audit = stub.auditCreates[0].data;
    assert.strictEqual(audit.actorId, 'admin-1');
    assert.strictEqual(audit.actorRole, 'SUPER_ADMIN');
    assert.strictEqual(audit.action, 'CONTENT_PAGE_PUBLISHED');
    assert.strictEqual(audit.entityType, 'ContentPage');
    assert.strictEqual(audit.entityId, 'robotics');
    assert.ok(!JSON.stringify(audit).includes('CleanBot'));
  });
});

describe('publish concurrency', () => {
  it('rejects a stale token without writing anything', async () => {
    const stub = publishRepositoryStub();
    await assert.rejects(
      stub.repository.publish(publishCommand({ expectedUpdatedAt: '2025-01-01T00:00:00.000Z' })),
      VersionConflictError,
    );
    assert.strictEqual(stub.updateValues.length, 0);
    assert.strictEqual(stub.revisions.length, 0);
    assert.strictEqual(stub.auditCreates.length, 0);
  });

  it('advances the token for same-ms and backward clocks', async () => {
    const before = new Date('2026-01-01T00:00:00.000Z').getTime();
    const sameMs = publishRepositoryStub();
    await sameMs.repository.publish(
      publishCommand({ now: new Date(before), expectedUpdatedAt: new Date(before).toISOString() }),
    );
    assert.ok((sameMs.updateValues[2] as Date).getTime() > before);

    const backward = publishRepositoryStub();
    await backward.repository.publish(
      publishCommand({
        now: new Date(before - 120_000),
        expectedUpdatedAt: new Date(before).toISOString(),
      }),
    );
    assert.ok((backward.updateValues[2] as Date).getTime() > before);
  });

  it('prevents a second publisher reusing the same token', async () => {
    const stub = publishRepositoryStub();
    await stub.repository.publish(publishCommand());
    await assert.rejects(stub.repository.publish(publishCommand()), VersionConflictError);
    assert.strictEqual(stub.revisions.length, 1);
    assert.strictEqual(stub.auditCreates.length, 1);
  });
});
