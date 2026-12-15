/** CMS03-C1-R: direct and wrapped PostgreSQL SQLSTATE translation (no DB). */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { Prisma } from '@/lib/generated/prisma/client';
import {
  postgresCode,
  translatePersistenceFailure,
} from '@/server/admin/content/content-persistence';
import {
  DatabaseFailureError,
  VersionConflictError,
} from '@/server/admin/content/content-draft-errors';
import { ContentStoreUnavailableError } from '@/server/admin/content/content-read-errors';

function pgError(code: string) {
  return Object.assign(new Error('database error'), { code });
}

function wrapped(code: string, meta?: Record<string, unknown>) {
  return new Prisma.PrismaClientKnownRequestError('wrapped error', {
    code,
    clientVersion: '7.8.0',
    ...(meta ? { meta } : {}),
  });
}

describe('postgresCode', () => {
  it('recognizes direct SQLSTATE values containing letters', () => {
    assert.strictEqual(postgresCode(pgError('42P01')), '42P01');
    assert.strictEqual(postgresCode(pgError('40P01')), '40P01');
    assert.strictEqual(postgresCode(pgError('23505')), '23505');
  });

  it('recognizes wrapped Prisma errors and P2021', () => {
    assert.strictEqual(postgresCode(wrapped('P2010', { code: '42P01' })), '42P01');
    assert.strictEqual(postgresCode(wrapped('P2034', { code: '40P01' })), '40P01');
    assert.strictEqual(postgresCode(wrapped('P2021')), '42P01');
    assert.strictEqual(postgresCode(wrapped('P2034')), '40001');
  });

  it('walks nested causes without treating Prisma codes as SQLSTATE', () => {
    const nested = Object.assign(new Error('outer'), {
      code: 'P2010',
      cause: pgError('42P01'),
    });
    assert.strictEqual(postgresCode(nested), '42P01');
    assert.strictEqual(postgresCode(new Error('plain')), undefined);
  });
});

describe('translatePersistenceFailure', () => {
  it('maps direct missing-table and conflict SQLSTATEs', () => {
    assert.throws(
      () => translatePersistenceFailure(pgError('42P01')),
      ContentStoreUnavailableError,
    );
    assert.throws(() => translatePersistenceFailure(pgError('40P01')), VersionConflictError);
    assert.throws(() => translatePersistenceFailure(pgError('23505')), VersionConflictError);
  });

  it('maps wrapped Prisma errors consistently', () => {
    assert.throws(
      () => translatePersistenceFailure(wrapped('P2010', { code: '42P01' })),
      ContentStoreUnavailableError,
    );
    assert.throws(
      () => translatePersistenceFailure(wrapped('P2034', { code: '40P01' })),
      VersionConflictError,
    );
  });

  it('falls back to a generic typed database failure', () => {
    assert.throws(() => translatePersistenceFailure(new Error('boom')), DatabaseFailureError);
  });
});
