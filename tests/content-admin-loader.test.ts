/**
 * CMS04-A admin content loader tests (pure DI factory, no DB/HTTP).
 * Covers authorization ordering, actual DTO passthrough, and every
 * explicit state — missing page vs unavailable store kept distinct.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { AuthenticationError, AuthorizationError } from '@/server/auth/errors';
import { ROLE_PERMISSION_SETS } from '@/server/auth/permission-catalog';
import { createAdminContentPageLoader } from '@/server/admin/content/admin-content-loader';
import {
  ContentPageNotFoundError,
  ContentStoreUnavailableError,
  InvalidContentError,
  UnsupportedPageKeyError,
} from '@/server/admin/content/content-read-errors';
import type { ContentPageReadDto } from '@/server/admin/content/content-read-types';
import { validDocument } from './robotics-content-fixtures.ts';

function dto(overrides: Partial<ContentPageReadDto> = {}): ContentPageReadDto {
  return {
    key: 'robotics',
    status: 'PUBLISHED',
    schemaVersion: 1,
    draft: validDocument(),
    published: validDocument(),
    publishedAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-03T00:00:00.000Z',
    ...overrides,
  };
}

interface HarnessOpts {
  permissions?: readonly string[];
  authorizeError?: unknown;
  readError?: unknown;
  readDto?: ContentPageReadDto;
}

function harness(opts: HarnessOpts = {}) {
  const order: string[] = [];
  const readCalls: Array<{ key: string }> = [];
  const load = createAdminContentPageLoader({
    authorize: async () => {
      order.push('authorize');
      if (opts.authorizeError) throw opts.authorizeError;
      return opts.permissions ?? ROLE_PERMISSION_SETS.SUPER_ADMIN;
    },
    read: async (params) => {
      order.push('read');
      readCalls.push(params);
      if (opts.readError) throw opts.readError;
      return opts.readDto ?? dto();
    },
  });
  return { load, order, readCalls };
}

describe('admin content loader', () => {
  it('returns the actual DTO unchanged, authorizing before reading', async () => {
    const expected = dto();
    const { load, order, readCalls } = harness({ readDto: expected });
    const result = await load('robotics');
    assert.equal(result.kind, 'ready');
    if (result.kind !== 'ready') return;
    assert.strictEqual(result.dto, expected);
    assert.deepEqual(result.permissions, ROLE_PERMISSION_SETS.SUPER_ADMIN);
    assert.deepEqual(order, ['authorize', 'read']);
    assert.deepEqual(readCalls, [{ key: 'robotics' }]);
  });

  for (const status of ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const) {
    it(`passes through ${status} DTOs without altering status/timestamps`, async () => {
      const expected = dto({
        status,
        publishedAt: status === 'DRAFT' ? null : '2026-01-02T00:00:00.000Z',
      });
      const { load } = harness({ readDto: expected });
      const result = await load('robotics');
      assert.equal(result.kind, 'ready');
      if (result.kind !== 'ready') return;
      assert.equal(result.dto.status, status);
      assert.equal(result.dto.publishedAt, expected.publishedAt);
      assert.equal(result.dto.updatedAt, '2026-01-03T00:00:00.000Z');
      assert.equal(result.dto.schemaVersion, 1);
    });
  }

  it('denied callers never reach the read service (unauthorized)', async () => {
    const { load, readCalls } = harness({ authorizeError: new AuthorizationError() });
    const result = await load('robotics');
    assert.equal(result.kind, 'unauthorized');
    assert.deepEqual(readCalls, []);
  });

  it('unauthenticated callers never reach the read service', async () => {
    const { load, readCalls } = harness({ authorizeError: new AuthenticationError() });
    const result = await load('robotics');
    assert.equal(result.kind, 'unauthenticated');
    assert.deepEqual(readCalls, []);
  });

  it('unsupported keys are rejected after authorization, before read', async () => {
    const { load, order, readCalls } = harness();
    const result = await load('about');
    assert.equal(result.kind, 'unsupported');
    assert.deepEqual(order, ['authorize']);
    assert.deepEqual(readCalls, []);
  });

  it('missing ContentPage is distinct from an unavailable store', async () => {
    const missing = harness({ readError: new ContentPageNotFoundError() });
    assert.equal((await missing.load('robotics')).kind, 'not_found');

    const unavailable = harness({ readError: new ContentStoreUnavailableError() });
    assert.equal((await unavailable.load('robotics')).kind, 'unavailable');
  });

  it('maps invalid stored documents and unsupported errors from the service', async () => {
    const invalid = harness({ readError: new InvalidContentError() });
    assert.equal((await invalid.load('robotics')).kind, 'invalid');

    const unsupported = harness({ readError: new UnsupportedPageKeyError() });
    assert.equal((await unsupported.load('robotics')).kind, 'unsupported');
  });

  it('sanitizes unexpected failures to a generic error state', async () => {
    const { load } = harness({ readError: new Error('SQL SELECT secret /srv/app/db.ts') });
    const result = await load('robotics');
    assert.equal(result.kind, 'error');
    assert.ok(!JSON.stringify(result).includes('SQL'));
    assert.ok(!JSON.stringify(result).includes('/srv/app'));
  });

  it('performs no mutations: only authorize + read are invoked on load', async () => {
    const { load, order } = harness();
    await load('robotics');
    assert.deepEqual(order, ['authorize', 'read']);
  });
});
