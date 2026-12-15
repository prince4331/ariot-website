/**
 * CMS03-D2 lifecycle request-security regressions (mocked API-level).
 * Real Request/ReadableStream against DI cores with fake gates: NO HTTP
 * server, NO session, NO PostgreSQL. Origin policy lives in
 * content-lifecycle-origin-security.test.ts.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { AuthorizationError } from '@/server/auth/errors';
import { MAX_LIFECYCLE_BODY_BYTES } from '@/server/admin/content/content-api-request';
import {
  ADMIN_ORIGIN,
  assertNoStore,
  BASE,
  denyAuth,
  instrumentBody,
  json,
  lifecycleRequest,
  makePublish,
  makeRestore,
  makeUnpublish,
  NEXT,
  TOKEN,
} from './content-lifecycle-api-fixtures.ts';

describe('authorization preflight runs before body consumption', () => {
  it('publish rejects unauthenticated callers without touching the body', async () => {
    const { handler, calls } = makePublish({ authorize: denyAuth });
    const req = lifecycleRequest('publish', { expectedUpdatedAt: TOKEN });
    const accesses = instrumentBody(req);
    const response = await handler('robotics', req);
    assert.equal(response.status, 401);
    assert.equal(accesses(), 0);
    assert.deepEqual(calls, []);
    assertNoStore(response);
  });

  it('restore rejects unauthenticated callers without touching the body', async () => {
    const { handler, calls } = makeRestore({ authorize: denyAuth });
    const req = lifecycleRequest('restore', { revision: 1, expectedUpdatedAt: TOKEN });
    const accesses = instrumentBody(req);
    const response = await handler('robotics', req);
    assert.equal(response.status, 401);
    assert.equal(accesses(), 0);
    assert.deepEqual(calls, []);
    assertNoStore(response);
  });

  it('unpublish rejects forbidden callers without touching the body', async () => {
    const deny = async (): Promise<void> => {
      throw new AuthorizationError();
    };
    const { handler, calls } = makeUnpublish({ authorize: deny });
    const req = lifecycleRequest('unpublish', { expectedUpdatedAt: TOKEN });
    const accesses = instrumentBody(req);
    const response = await handler('robotics', req);
    assert.equal(response.status, 403);
    assert.equal(accesses(), 0);
    assert.deepEqual(calls, []);
    assertNoStore(response);
  });
});

describe('bounded lifecycle body (4 KiB)', () => {
  it('rejects an oversized declared Content-Length before the service', async () => {
    const { handler, calls } = makePublish();
    const response = await handler(
      'robotics',
      lifecycleRequest(
        'publish',
        { expectedUpdatedAt: TOKEN },
        {
          'content-length': String(MAX_LIFECYCLE_BODY_BYTES + 1),
        },
      ),
    );
    assert.equal(response.status, 413);
    assert.equal((await json(response)).code, 'CONTENT_BODY_TOO_LARGE');
    assert.deepEqual(calls, []);
    assertNoStore(response);
  });

  it('rejects an oversized streamed body without Content-Length', async () => {
    let pulls = 0;
    const base = JSON.stringify({ expectedUpdatedAt: TOKEN });
    const bytes = new TextEncoder().encode(`${base}${' '.repeat(MAX_LIFECYCLE_BODY_BYTES)}`);
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        if (pulls === 1) controller.enqueue(bytes);
        else controller.close();
      },
    });
    const req = new Request(`${BASE}/publish`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ADMIN_ORIGIN },
      body: stream,
      duplex: 'half',
    } as RequestInit);
    const { handler, calls } = makePublish();
    const response = await handler('robotics', req);
    assert.equal(response.status, 413);
    assert.deepEqual(calls, []);
    assertNoStore(response);
  });

  it('rejects malformed JSON and invalid UTF-8', async () => {
    const { handler, calls } = makePublish();
    const malformed = await handler('robotics', lifecycleRequest('publish', '{'));
    assert.equal(malformed.status, 400);
    assert.equal((await json(malformed)).code, 'CONTENT_INVALID_JSON');
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([0x7b, 0xff, 0x7d]));
        controller.close();
      },
    });
    const req = new Request(`${BASE}/publish`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ADMIN_ORIGIN },
      body: stream,
      duplex: 'half',
    } as RequestInit);
    const utf8 = await handler('robotics', req);
    assert.equal(utf8.status, 400);
    assert.deepEqual(calls, []);
    assertNoStore(malformed);
    assertNoStore(utf8);
  });

  it('rejects a non-JSON content type', async () => {
    const { handler, calls } = makePublish();
    const response = await handler(
      'robotics',
      lifecycleRequest('publish', { expectedUpdatedAt: TOKEN }, { 'content-type': 'text/plain' }),
    );
    assert.equal(response.status, 415);
    assert.equal((await json(response)).code, 'CONTENT_UNSUPPORTED_MEDIA_TYPE');
    assert.deepEqual(calls, []);
    assertNoStore(response);
  });
});

describe('strict lifecycle bodies', () => {
  it('rejects route-key override, unknown, and publication fields', async () => {
    const attempts: Array<Record<string, unknown>> = [
      { expectedUpdatedAt: TOKEN, key: 'about' },
      { expectedUpdatedAt: TOKEN, surprise: 1 },
      { expectedUpdatedAt: TOKEN, document: {}, publishedContent: {} },
      { expectedUpdatedAt: TOKEN, status: 'PUBLISHED', publishedAt: TOKEN, revision: 3 },
      { expectedUpdatedAt: TOKEN, actor: 'admin-1', updatedAt: NEXT },
    ];
    for (const body of attempts) {
      const { handler, calls } = makePublish();
      const response = await handler('robotics', lifecycleRequest('publish', body));
      assert.equal(response.status, 422, JSON.stringify(body));
      assert.deepEqual(calls, []);
      assertNoStore(response);
    }
  });

  it('restore rejects client-provided historical content', async () => {
    const attempts: Array<Record<string, unknown>> = [
      { revision: 1, expectedUpdatedAt: TOKEN, document: {} },
      { revision: 1, expectedUpdatedAt: TOKEN, publishedContent: {} },
      { revision: 1, expectedUpdatedAt: TOKEN, content: {} },
      { revision: 1, expectedUpdatedAt: TOKEN, key: 'about' },
    ];
    for (const body of attempts) {
      const { handler, calls } = makeRestore();
      const response = await handler('robotics', lifecycleRequest('restore', body));
      assert.equal(response.status, 422, JSON.stringify(body));
      assert.deepEqual(calls, []);
      assertNoStore(response);
    }
  });

  it('rejects missing and malformed concurrency tokens', async () => {
    for (const body of [{}, { expectedUpdatedAt: 'yesterday' }, { expectedUpdatedAt: null }]) {
      const { handler, calls } = makePublish();
      const response = await handler('robotics', lifecycleRequest('publish', body));
      assert.equal(response.status, 422, JSON.stringify(body));
      assert.deepEqual(calls, []);
      assertNoStore(response);
    }
  });

  it('rejects invalid revision numbers and accepts the PostgreSQL max', async () => {
    for (const revision of [0, -1, 1.5, '1', 2_147_483_648, null]) {
      const { handler, calls } = makeRestore();
      const response = await handler(
        'robotics',
        lifecycleRequest('restore', { revision, expectedUpdatedAt: TOKEN }),
      );
      assert.equal(response.status, 422, String(revision));
      assert.deepEqual(calls, []);
      assertNoStore(response);
    }
    const { handler, calls } = makeRestore();
    const ok = await handler(
      'robotics',
      lifecycleRequest('restore', { revision: 2_147_483_647, expectedUpdatedAt: TOKEN }),
    );
    assert.equal(ok.status, 200);
    assert.equal((await json(ok)).revision, 2_147_483_647);
    assert.equal(calls.length, 1);
    assertNoStore(ok);
  });
});
