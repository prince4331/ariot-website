/** CMS04-C API client tests: exact contracts, errors, malformed payloads. */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  ContentApiClientError,
  createContentApiClient,
  type FetchFn,
} from '@/components/admin/content/content-api-client';
import { validDocument } from './robotics-content-fixtures.ts';

const TOKEN = '2026-01-01T00:00:00.000Z';
const NEXT = '2026-02-01T00:00:00.000Z';

interface Captured {
  url: string;
  init?: RequestInit;
}

function fakeFetch(response: () => Response, captured: Captured[]): FetchFn {
  return async (input, init) => {
    captured.push({ url: input, init });
    return response();
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function readDtoBody() {
  return {
    key: 'robotics',
    status: 'PUBLISHED',
    schemaVersion: 1,
    draft: validDocument(),
    published: validDocument(),
    publishedAt: TOKEN,
    updatedAt: NEXT,
    revisions: [{ revision: 2, publishedAt: TOKEN, publishedBy: 'admin-1' }],
  };
}

describe('content API client requests', () => {
  it('saveDraft PUTs exactly {document, expectedUpdatedAt} and parses the result', async () => {
    const captured: Captured[] = [];
    const client = createContentApiClient(
      fakeFetch(
        () =>
          jsonResponse({
            ok: true,
            key: 'robotics',
            outcome: 'updated',
            schemaVersion: 1,
            updatedAt: NEXT,
          }),
        captured,
      ),
    );
    const doc = validDocument();
    const result = await client.saveDraft('robotics', doc, TOKEN);
    assert.equal(result.updatedAt, NEXT);
    assert.equal(result.outcome, 'updated');
    assert.equal(captured.length, 1);
    assert.equal(captured[0]?.url, '/api/admin/content/robotics/draft');
    assert.equal(captured[0]?.init?.method, 'PUT');
    assert.deepEqual(JSON.parse(String(captured[0]?.init?.body)), {
      document: doc,
      expectedUpdatedAt: TOKEN,
    });
    assert.equal(captured[0]?.init?.credentials, 'same-origin');
  });

  it('publish sends ONLY expectedUpdatedAt', async () => {
    const captured: Captured[] = [];
    const client = createContentApiClient(
      fakeFetch(
        () =>
          jsonResponse({
            ok: true,
            key: 'robotics',
            status: 'PUBLISHED',
            schemaVersion: 1,
            publishedAt: TOKEN,
            revision: 3,
            updatedAt: NEXT,
          }),
        captured,
      ),
    );
    const result = await client.publish('robotics', TOKEN);
    assert.equal(result.revision, 3);
    assert.deepEqual(JSON.parse(String(captured[0]?.init?.body)), { expectedUpdatedAt: TOKEN });
    assert.equal(captured[0]?.init?.method, 'POST');
    assert.ok(String(captured[0]?.url).endsWith('/publish'));
  });

  it('unpublish sends only the token and parses the null publishedAt', async () => {
    const captured: Captured[] = [];
    const client = createContentApiClient(
      fakeFetch(
        () =>
          jsonResponse({
            ok: true,
            key: 'robotics',
            status: 'DRAFT',
            publishedAt: null,
            schemaVersion: 1,
            updatedAt: NEXT,
          }),
        captured,
      ),
    );
    const result = await client.unpublish('robotics', TOKEN);
    assert.equal(result.status, 'DRAFT');
    assert.equal(result.publishedAt, null);
    assert.deepEqual(JSON.parse(String(captured[0]?.init?.body)), { expectedUpdatedAt: TOKEN });
  });

  it('restore sends exactly {revision, expectedUpdatedAt}', async () => {
    const captured: Captured[] = [];
    const client = createContentApiClient(
      fakeFetch(
        () =>
          jsonResponse({
            ok: true,
            key: 'robotics',
            revision: 2,
            status: 'PUBLISHED',
            publishedAt: TOKEN,
            schemaVersion: 1,
            updatedAt: NEXT,
          }),
        captured,
      ),
    );
    const result = await client.restore('robotics', 2, TOKEN);
    assert.equal(result.revision, 2);
    assert.deepEqual(JSON.parse(String(captured[0]?.init?.body)), {
      revision: 2,
      expectedUpdatedAt: TOKEN,
    });
  });

  it('getContent requests revisions only when asked and validates the DTO', async () => {
    const captured: Captured[] = [];
    const client = createContentApiClient(fakeFetch(() => jsonResponse(readDtoBody()), captured));
    const dto = await client.getContent('robotics', true);
    assert.equal(captured[0]?.url, '/api/admin/content/robotics?includeRevisions=true');
    assert.equal(dto.status, 'PUBLISHED');
    assert.equal(dto.revisions?.[0]?.revision, 2);
    assert.equal(dto.draft.hero.heading, validDocument().hero.heading);
  });
});

describe('content API client failures', () => {
  it('preserves stable server error codes (version conflict)', async () => {
    const client = createContentApiClient(
      fakeFetch(
        () =>
          jsonResponse(
            {
              ok: false,
              type: 'conflict',
              code: 'CONTENT_VERSION_CONFLICT',
              message: 'This content was updated elsewhere.',
            },
            409,
          ),
        [],
      ),
    );
    await assert.rejects(client.saveDraft('robotics', validDocument(), TOKEN), (err: unknown) => {
      assert.ok(err instanceof ContentApiClientError);
      assert.equal(err.code, 'CONTENT_VERSION_CONFLICT');
      assert.equal(err.status, 409);
      return true;
    });
  });

  it('maps network failures safely without leaking detail', async () => {
    const client = createContentApiClient(async () => {
      throw new Error('socket hang up at 10.0.0.5');
    });
    await assert.rejects(client.publish('robotics', TOKEN), (err: unknown) => {
      assert.ok(err instanceof ContentApiClientError);
      assert.equal(err.code, 'CONTENT_NETWORK_ERROR');
      assert.ok(!err.message.includes('10.0.0.5'));
      return true;
    });
  });

  it('rejects malformed success payloads instead of trusting them', async () => {
    const missingToken = createContentApiClient(
      fakeFetch(
        () => jsonResponse({ ok: true, key: 'robotics', outcome: 'updated', schemaVersion: 1 }),
        [],
      ),
    );
    await assert.rejects(
      missingToken.saveDraft('robotics', validDocument(), TOKEN),
      (err: unknown) =>
        err instanceof ContentApiClientError && err.code === 'CONTENT_MALFORMED_RESPONSE',
    );

    const badDto = createContentApiClient(
      fakeFetch(() => jsonResponse({ ...readDtoBody(), draft: { nope: true } }), []),
    );
    await assert.rejects(
      badDto.getContent('robotics'),
      (err: unknown) =>
        err instanceof ContentApiClientError && err.code === 'CONTENT_MALFORMED_RESPONSE',
    );
  });

  it('never retries mutations automatically (exactly one fetch per call)', async () => {
    let calls = 0;
    const client = createContentApiClient(async () => {
      calls += 1;
      return jsonResponse(
        { ok: false, code: 'CONTENT_INTERNAL_ERROR', message: 'Internal server error.' },
        500,
      );
    });
    await assert.rejects(client.publish('robotics', TOKEN));
    assert.equal(calls, 1);
  });
});
