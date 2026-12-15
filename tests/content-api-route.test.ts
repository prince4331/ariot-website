/** CMS03-D1 mocked API-level tests — DI route cores, no server/session/DB. */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { AuthenticationError, AuthorizationError } from '@/server/auth/errors';
import { PERMISSIONS, ROLE_PERMISSION_SETS, hasPermission } from '@/server/auth/permission-catalog';
import {
  createGetContentApi,
  createSaveContentDraftApi,
} from '@/server/admin/content/content-api-handlers';
import { MAX_DRAFT_BODY_BYTES } from '@/server/admin/content/content-api-request';
import {
  DatabaseFailureError,
  VersionConflictError,
} from '@/server/admin/content/content-draft-errors';
import {
  ContentPageNotFoundError,
  ContentStoreUnavailableError,
  UnsupportedPageKeyError,
} from '@/server/admin/content/content-read-errors';
import type { GetContentPageParams } from '@/server/admin/content/content-read-types';
import type { DraftSaveResult } from '@/server/admin/content/content-draft-types';
import { validDocument } from './robotics-content-fixtures.ts';

const BASE = 'https://admin.ariottech.com/api/admin/content/robotics';
const TOKEN = '2026-01-01T00:00:00.000Z';
const NEXT_TOKEN = '2026-02-01T00:00:00.000Z';

type Role = keyof typeof ROLE_PERMISSION_SETS;

function assertAccess(role: Role | null, permission: string): void {
  if (!role) throw new AuthenticationError();
  if (!hasPermission(ROLE_PERMISSION_SETS[role], permission)) throw new AuthorizationError();
}

function readDto() {
  return {
    key: 'robotics' as const,
    status: 'PUBLISHED' as const,
    schemaVersion: 1,
    draft: validDocument(),
    published: validDocument(),
    publishedAt: TOKEN,
    updatedAt: TOKEN,
  };
}

function draftResult(): DraftSaveResult {
  return { key: 'robotics', outcome: 'updated', schemaVersion: 1, updatedAt: NEXT_TOKEN };
}

function readRequest(query = ''): Request {
  return new Request(`${BASE}${query}`);
}

function draftRequest(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`${BASE}/draft`, {
    method: 'PUT',
    headers: {
      'content-type': 'application/json',
      origin: 'https://admin.ariottech.com',
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function validBody(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { document: validDocument(), expectedUpdatedAt: TOKEN, ...extra };
}

function readService(role: Role | null, failure?: unknown, dto = readDto()) {
  const calls: GetContentPageParams[] = [];
  const handler = createGetContentApi(async (params) => {
    assertAccess(role, PERMISSIONS.content.read);
    calls.push(params);
    if (failure) throw failure;
    if (params.key !== 'robotics') throw new UnsupportedPageKeyError();
    return dto;
  });
  return { handler, calls };
}

function draftService(role: Role | null, failure?: unknown, result = draftResult()) {
  const calls: unknown[] = [];
  const handler = createSaveContentDraftApi({
    authorize: async () => assertAccess(role, PERMISSIONS.content.write),
    save: async (input) => {
      assertAccess(role, PERMISSIONS.content.write); // service-level defense
      calls.push(input);
      if (failure) throw failure;
      return result;
    },
  });
  return { handler, calls };
}

function assertNoStore(response: Response): void {
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
}

async function json(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

describe('GET /api/admin/content/[key] (mocked API)', () => {
  for (const role of ['SUPER_ADMIN', 'CONTENT_ADMIN'] as const) {
    it(`allows ${role} and returns the validated DTO`, async () => {
      const dto = readDto();
      const { handler, calls } = readService(role, undefined, dto);
      const response = await handler('robotics', readRequest());
      assert.equal(response.status, 200);
      assert.deepEqual(await json(response), dto);
      assert.deepEqual(calls, [{ key: 'robotics', includeRevisions: false }]);
      assertNoStore(response);
    });
  }

  it('denies unauthenticated callers without leaking draft content', async () => {
    const { handler, calls } = readService(null);
    const response = await handler('robotics', readRequest());
    assert.equal(response.status, 401);
    const body = await json(response);
    assert.equal(body.code, 'AUTHENTICATION_REQUIRED');
    assert.ok(!('draft' in body));
    assert.deepEqual(calls, []);
    assertNoStore(response);
  });

  for (const role of ['SUPPORT_ADMIN', 'SALES_ADMIN'] as const) {
    it(`denies ${role} with 403`, async () => {
      const { handler } = readService(role);
      const response = await handler('robotics', readRequest());
      assert.equal(response.status, 403);
      assert.equal((await json(response)).code, 'AUTHORIZATION_DENIED');
      assertNoStore(response);
    });
  }

  it('maps unsupported keys and missing pages to 404', async () => {
    const unsupported = readService('SUPER_ADMIN');
    const bad = await unsupported.handler('about', readRequest());
    assert.equal(bad.status, 404);
    assert.equal((await json(bad)).code, 'CONTENT_PAGE_UNSUPPORTED');

    const missing = readService('SUPER_ADMIN', new ContentPageNotFoundError());
    const response = await missing.handler('robotics', readRequest());
    assert.equal(response.status, 404);
    assertNoStore(response);
  });

  it('rejects malformed or ambiguous query parameters', async () => {
    const { handler, calls } = readService('SUPER_ADMIN');
    for (const query of [
      '?includeRevisions=TRUE',
      '?includeRevisions=1',
      '?other=1',
      '?includeRevisions=true&includeRevisions=false',
    ]) {
      const response = await handler('robotics', readRequest(query));
      assert.equal(response.status, 400, query);
      assert.equal((await json(response)).code, 'CONTENT_INVALID_QUERY');
      assertNoStore(response);
    }
    assert.deepEqual(calls, []);
  });

  it('exposes revision metadata only when explicitly requested', async () => {
    const revisions = [{ revision: 1, publishedAt: TOKEN, publishedBy: 'admin-1' }];
    const dto = { ...readDto(), revisions };
    const { handler, calls } = readService('SUPER_ADMIN', undefined, dto);
    const response = await handler('robotics', readRequest('?includeRevisions=true'));
    assert.equal(response.status, 200);
    assert.deepEqual((await json(response)).revisions, revisions);
    assert.deepEqual(calls, [{ key: 'robotics', includeRevisions: true }]);
  });

  it('maps an unavailable store to 503 with no-store', async () => {
    const { handler } = readService('SUPER_ADMIN', new ContentStoreUnavailableError());
    const response = await handler('robotics', readRequest());
    assert.equal(response.status, 503);
    assert.equal((await json(response)).code, 'CONTENT_STORE_UNAVAILABLE');
    assertNoStore(response);
  });
});

describe('PUT /api/admin/content/[key]/draft (mocked API)', () => {
  it('saves a new draft and returns the committed token', async () => {
    const { handler, calls } = draftService('CONTENT_ADMIN');
    const body = { document: validDocument() };
    const response = await handler('robotics', draftRequest(body));
    assert.equal(response.status, 200);
    assert.equal((await json(response)).updatedAt, NEXT_TOKEN);
    assert.deepEqual(calls, [{ document: body.document, key: 'robotics' }]);
    assertNoStore(response);
  });

  it('preserves the concurrency token on an authorized update', async () => {
    const { handler, calls } = draftService('SUPER_ADMIN');
    const response = await handler('robotics', draftRequest(validBody()));
    assert.equal(response.status, 200);
    assert.deepEqual(calls, [
      { document: validDocument(), expectedUpdatedAt: TOKEN, key: 'robotics' },
    ]);
  });

  it('denies unauthenticated and forbidden callers', async () => {
    for (const [role, status] of [
      [null, 401],
      ['SUPPORT_ADMIN', 403],
    ] as const) {
      const { handler, calls } = draftService(role);
      const response = await handler('robotics', draftRequest(validBody()));
      assert.equal(response.status, status);
      assert.deepEqual(calls, []);
      assertNoStore(response);
    }
  });

  it('maps malformed JSON, bad documents, and content types', async () => {
    const { handler, calls } = draftService('SUPER_ADMIN');
    const malformed = await handler('robotics', draftRequest('{'));
    assert.equal(malformed.status, 400);
    assert.equal((await json(malformed)).code, 'CONTENT_INVALID_JSON');

    const invalid = await handler('robotics', draftRequest({ document: {} }));
    assert.equal(invalid.status, 422);

    const media = await handler(
      'robotics',
      draftRequest(validBody(), { 'content-type': 'text/plain' }),
    );
    assert.equal(media.status, 415);
    assert.equal((await json(media)).code, 'CONTENT_UNSUPPORTED_MEDIA_TYPE');
    assert.deepEqual(calls, []);
  });

  it('rejects oversized bodies before parsing', async () => {
    const { handler, calls } = draftService('SUPER_ADMIN');
    const request = draftRequest(validBody(), {
      'content-length': String(MAX_DRAFT_BODY_BYTES + 1),
    });
    const response = await handler('robotics', request);
    assert.equal(response.status, 413);
    assert.equal((await json(response)).code, 'CONTENT_BODY_TOO_LARGE');
    assert.deepEqual(calls, []);
  });

  it('rejects unknown, key-override, and publication fields', async () => {
    const { handler, calls } = draftService('SUPER_ADMIN');
    const attempts = [
      validBody({ surprise: 1 }),
      validBody({ key: 'about' }),
      validBody({
        status: 'PUBLISHED',
        publishedContent: validDocument(),
        publishedAt: TOKEN,
        revision: 3,
      }),
    ];
    for (const body of attempts) {
      const response = await handler('robotics', draftRequest(body));
      assert.equal(response.status, 422);
      assertNoStore(response);
    }
    assert.deepEqual(calls, []);
  });

  it('rejects cross-origin mutations before reaching the service', async () => {
    const { handler, calls } = draftService('SUPER_ADMIN');
    const response = await handler(
      'robotics',
      draftRequest(validBody(), { origin: 'https://evil.example.com', cookie: 'session=1' }),
    );
    assert.equal(response.status, 403);
    assert.equal((await json(response)).code, 'CONTENT_ORIGIN_FORBIDDEN');
    assert.deepEqual(calls, []);
  });

  it('maps stale tokens and sanitizes database failures', async () => {
    const stale = draftService('SUPER_ADMIN', new VersionConflictError());
    const conflict = await stale.handler('robotics', draftRequest(validBody()));
    assert.equal(conflict.status, 409);
    assert.equal((await json(conflict)).code, 'CONTENT_VERSION_CONFLICT');

    const failed = draftService('SUPER_ADMIN', new Error('SQL SELECT secret FROM users'));
    const response = await failed.handler('robotics', draftRequest(validBody()));
    assert.equal(response.status, 500);
    const body = await json(response);
    assert.equal(body.message, 'Internal server error.');
    assert.ok(!JSON.stringify(body).includes('SQL SELECT'));
    assertNoStore(response);

    const known = draftService('SUPER_ADMIN', new DatabaseFailureError());
    assert.equal((await known.handler('robotics', draftRequest(validBody()))).status, 500);
  });
});
