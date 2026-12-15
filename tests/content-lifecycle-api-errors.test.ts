/**
 * CMS03-D2 mocked lifecycle error-mapping tests (no HTTP server/DB).
 * Covers Step 5 mappings plus preserved auth/validation/DB mappings.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { AuthorizationError } from '@/server/auth/errors';
import { ROLE_PERMISSION_SETS } from '@/server/auth/permission-catalog';
import { createPublishContentApi } from '@/server/admin/content/content-lifecycle-handlers';
import {
  DatabaseFailureError,
  VersionConflictError,
} from '@/server/admin/content/content-draft-errors';
import {
  ArchivedPageError,
  InvalidMediaReferenceError,
} from '@/server/admin/content/content-publish-errors';
import { ContentStoreUnavailableError } from '@/server/admin/content/content-read-errors';
import {
  NotPublishedError,
  RevisionNotFoundError,
} from '@/server/admin/content/content-state-errors';
import {
  assertNoStore,
  json,
  lifecycleRequest,
  makePublish,
  makeRestore,
  makeUnpublish,
  roleGrant,
  TOKEN,
} from './content-lifecycle-api-fixtures.ts';

describe('lifecycle error mapping (mocked)', () => {
  const cases: Array<[string, unknown, number, string]> = [
    ['invalid media', new InvalidMediaReferenceError(), 422, 'CONTENT_MEDIA_INVALID'],
    ['archived page', new ArchivedPageError(), 409, 'CONTENT_PAGE_ARCHIVED'],
    ['stale token', new VersionConflictError(), 409, 'CONTENT_VERSION_CONFLICT'],
    ['store unavailable', new ContentStoreUnavailableError(), 503, 'CONTENT_STORE_UNAVAILABLE'],
    ['database failure', new DatabaseFailureError(), 500, 'CONTENT_DATABASE_FAILURE'],
  ];
  for (const [name, failure, status, code] of cases) {
    it(`publish maps ${name} -> ${status} ${code}`, async () => {
      const { handler } = makePublish({ granted: roleGrant('SUPER_ADMIN'), failure });
      const response = await handler(
        'robotics',
        lifecycleRequest('publish', { expectedUpdatedAt: TOKEN }),
      );
      assert.equal(response.status, status);
      assert.equal((await json(response)).code, code);
      assertNoStore(response);
    });
  }

  it('unpublish maps already-unpublished pages to 409', async () => {
    const fail = makeUnpublish({
      granted: roleGrant('SUPER_ADMIN'),
      failure: new NotPublishedError(),
    });
    const response = await fail.handler(
      'robotics',
      lifecycleRequest('unpublish', { expectedUpdatedAt: TOKEN }),
    );
    assert.equal(response.status, 409);
    assert.equal((await json(response)).code, 'CONTENT_PAGE_NOT_PUBLISHED');
    assertNoStore(response);
  });

  it('restore maps missing revisions to 404', async () => {
    const fail = makeRestore({
      granted: ROLE_PERMISSION_SETS.SUPER_ADMIN,
      failure: new RevisionNotFoundError(),
    });
    const response = await fail.handler(
      'robotics',
      lifecycleRequest('restore', { revision: 99, expectedUpdatedAt: TOKEN }),
    );
    assert.equal(response.status, 404);
    assert.equal((await json(response)).code, 'CONTENT_REVISION_NOT_FOUND');
    assertNoStore(response);
  });

  it('restore maps stale tokens to 409', async () => {
    const fail = makeRestore({
      granted: ROLE_PERMISSION_SETS.SUPER_ADMIN,
      failure: new VersionConflictError(),
    });
    const response = await fail.handler(
      'robotics',
      lifecycleRequest('restore', { revision: 1, expectedUpdatedAt: TOKEN }),
    );
    assert.equal(response.status, 409);
    assert.equal((await json(response)).code, 'CONTENT_VERSION_CONFLICT');
    assertNoStore(response);
  });

  it('sanitizes unexpected errors (no SQL, paths, or stack detail)', async () => {
    const secret = 'SQL SELECT password FROM users /srv/app/secret.ts';
    const { handler } = makePublish({
      granted: roleGrant('SUPER_ADMIN'),
      failure: new Error(secret),
    });
    const response = await handler(
      'robotics',
      lifecycleRequest('publish', { expectedUpdatedAt: TOKEN }),
    );
    assert.equal(response.status, 500);
    const body = await json(response);
    assert.equal(body.code, 'CONTENT_INTERNAL_ERROR');
    assert.equal(body.message, 'Internal server error.');
    const serialized = JSON.stringify(body);
    assert.ok(!serialized.includes('SQL'));
    assert.ok(!serialized.includes('/srv/app'));
    assert.ok(!serialized.includes('secret.ts'));
    assertNoStore(response);
  });

  it('preserves service-level authorization as defense in depth', async () => {
    const handler = createPublishContentApi({
      authorize: async () => undefined,
      publish: async () => {
        throw new AuthorizationError();
      },
    });
    const response = await handler(
      'robotics',
      lifecycleRequest('publish', { expectedUpdatedAt: TOKEN }),
    );
    assert.equal(response.status, 403);
    assert.equal((await json(response)).code, 'AUTHORIZATION_DENIED');
    assertNoStore(response);
  });
});
