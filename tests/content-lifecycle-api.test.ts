/**
 * CMS03-D2 mocked API-level tests: authorization + lifecycle behaviour.
 * DI route cores with fake gates/services — NO HTTP server, session, or DB.
 * Real authenticated HTTP + PostgreSQL integration is separate (future).
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { PERMISSIONS, ROLE_PERMISSION_SETS } from '@/server/auth/permission-catalog';
import {
  assertNoStore,
  json,
  lifecycleRequest,
  makePublish,
  makeRestore,
  makeUnpublish,
  NEXT,
  roleGrant,
  TOKEN,
} from './content-lifecycle-api-fixtures.ts';

const DENIED = ['CONTENT_ADMIN', 'SUPPORT_ADMIN', 'SALES_ADMIN'] as const;

describe('publish API (mocked)', () => {
  it('SUPER_ADMIN publishes stored draft, returning revision + token', async () => {
    const { handler, calls } = makePublish({ granted: roleGrant('SUPER_ADMIN') });
    const response = await handler(
      'robotics',
      lifecycleRequest('publish', { expectedUpdatedAt: TOKEN }),
    );
    assert.equal(response.status, 200);
    const body = await json(response);
    assert.equal(body.ok, true);
    assert.equal(body.status, 'PUBLISHED');
    assert.equal(body.revision, 3);
    assert.equal(body.updatedAt, NEXT);
    assert.deepEqual(calls, [{ expectedUpdatedAt: TOKEN, key: 'robotics' }]);
    assertNoStore(response);
  });

  for (const role of DENIED) {
    it(`denies ${role} (no content.publish)`, async () => {
      const { handler, calls } = makePublish({ granted: roleGrant(role) });
      const response = await handler(
        'robotics',
        lifecycleRequest('publish', { expectedUpdatedAt: TOKEN }),
      );
      assert.equal(response.status, 403);
      assert.equal((await json(response)).code, 'AUTHORIZATION_DENIED');
      assert.deepEqual(calls, []);
      assertNoStore(response);
    });
  }

  it('rejects unauthenticated callers before the service', async () => {
    const { handler, calls } = makePublish({ granted: null });
    const response = await handler(
      'robotics',
      lifecycleRequest('publish', { expectedUpdatedAt: TOKEN }),
    );
    assert.equal(response.status, 401);
    assert.equal((await json(response)).code, 'AUTHENTICATION_REQUIRED');
    assert.deepEqual(calls, []);
    assertNoStore(response);
  });
});

describe('unpublish API (mocked)', () => {
  it('SUPER_ADMIN unpublishes and returns the new token', async () => {
    const { handler, calls } = makeUnpublish({ granted: roleGrant('SUPER_ADMIN') });
    const response = await handler(
      'robotics',
      lifecycleRequest('unpublish', { expectedUpdatedAt: TOKEN }),
    );
    assert.equal(response.status, 200);
    const body = await json(response);
    assert.equal(body.status, 'DRAFT');
    assert.equal(body.publishedAt, null);
    assert.equal(body.updatedAt, NEXT);
    assert.deepEqual(calls, [{ expectedUpdatedAt: TOKEN, key: 'robotics' }]);
    assertNoStore(response);
  });

  for (const role of DENIED) {
    it(`denies ${role}`, async () => {
      const { handler, calls } = makeUnpublish({ granted: roleGrant(role) });
      const response = await handler(
        'robotics',
        lifecycleRequest('unpublish', { expectedUpdatedAt: TOKEN }),
      );
      assert.equal(response.status, 403);
      assert.deepEqual(calls, []);
      assertNoStore(response);
    });
  }

  it('rejects unauthenticated callers', async () => {
    const { handler, calls } = makeUnpublish({ granted: null });
    const response = await handler(
      'robotics',
      lifecycleRequest('unpublish', { expectedUpdatedAt: TOKEN }),
    );
    assert.equal(response.status, 401);
    assert.deepEqual(calls, []);
    assertNoStore(response);
  });
});

describe('restore API (mocked)', () => {
  it('SUPER_ADMIN restores, returning revision + new token', async () => {
    const { handler, calls } = makeRestore({ granted: ROLE_PERMISSION_SETS.SUPER_ADMIN });
    const response = await handler(
      'robotics',
      lifecycleRequest('restore', { revision: 2, expectedUpdatedAt: TOKEN }),
    );
    assert.equal(response.status, 200);
    const body = await json(response);
    assert.equal(body.revision, 2);
    assert.equal(body.updatedAt, NEXT);
    assert.deepEqual(calls, [{ revision: 2, expectedUpdatedAt: TOKEN, key: 'robotics' }]);
    assertNoStore(response);
  });

  it('never sends client content/publication fields to the service', async () => {
    const { handler, calls } = makeRestore({ granted: ROLE_PERMISSION_SETS.SUPER_ADMIN });
    await handler(
      'robotics',
      lifecycleRequest('restore', { revision: 1, expectedUpdatedAt: TOKEN }),
    );
    const input = calls[0] as Record<string, unknown>;
    assert.deepEqual(Object.keys(input).sort(), ['expectedUpdatedAt', 'key', 'revision']);
    assert.ok(!('document' in input) && !('publishedContent' in input) && !('status' in input));
  });

  for (const role of DENIED) {
    it(`denies ${role} (restore needs write + publish)`, async () => {
      const { handler, calls } = makeRestore({ granted: ROLE_PERMISSION_SETS[role] });
      const response = await handler(
        'robotics',
        lifecycleRequest('restore', { revision: 1, expectedUpdatedAt: TOKEN }),
      );
      assert.equal(response.status, 403);
      assert.deepEqual(calls, []);
      assertNoStore(response);
    });
  }

  it('requires BOTH permissions: write-only and publish-only denied', async () => {
    for (const granted of [[PERMISSIONS.content.write], [PERMISSIONS.content.publish]] as const) {
      const { handler, calls } = makeRestore({ granted });
      const response = await handler(
        'robotics',
        lifecycleRequest('restore', { revision: 1, expectedUpdatedAt: TOKEN }),
      );
      assert.equal(response.status, 403);
      assert.deepEqual(calls, []);
      assertNoStore(response);
    }
    const both = makeRestore({ granted: [PERMISSIONS.content.write, PERMISSIONS.content.publish] });
    const ok = await both.handler(
      'robotics',
      lifecycleRequest('restore', { revision: 1, expectedUpdatedAt: TOKEN }),
    );
    assert.equal(ok.status, 200);
    assertNoStore(ok);
  });

  it('rejects unauthenticated callers', async () => {
    const { handler, calls } = makeRestore({ granted: null });
    const response = await handler(
      'robotics',
      lifecycleRequest('restore', { revision: 1, expectedUpdatedAt: TOKEN }),
    );
    assert.equal(response.status, 401);
    assert.deepEqual(calls, []);
    assertNoStore(response);
  });
});
