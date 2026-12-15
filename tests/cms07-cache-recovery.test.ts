import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createPublishContentApi,
  createRevalidateContentApi,
  createUnpublishContentApi,
} from '@/server/admin/content/content-lifecycle-handlers';
import { createContentLifecycleController } from '@/components/admin/content/content-lifecycle-controller';
import type { ContentLifecycleApi } from '@/components/admin/content/content-lifecycle-recovery';
import type { EditorLifecycleState } from '@/components/admin/content/content-editor-operations';
import { createContentApiClient } from '@/components/admin/content/content-api-client';
import { getCanonicalRoboticsInitialContent } from '@/lib/content/robotics-initial-content';

const TOKEN_1 = '2026-12-15T10:00:00.000Z';
const TOKEN_2 = '2026-12-15T10:05:00.000Z';

function makePostRequest(body: unknown, origin = 'https://admin.ariot.test'): Request {
  return new Request(`${origin}/api/admin/content/robotics/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin },
    body: JSON.stringify(body),
  });
}

describe('CMS07: cache invalidation failure & recovery', () => {
  it('retries transient onCommitted failure once without retrying DB publish', async () => {
    let publishCalls = 0;
    let revalidateCalls = 0;
    const handler = createPublishContentApi({
      authorize: async () => {},
      publish: async () => {
        publishCalls += 1;
        return {
          key: 'robotics',
          status: 'PUBLISHED',
          schemaVersion: 1,
          publishedAt: TOKEN_2,
          revision: 2,
          updatedAt: TOKEN_2,
        };
      },
      onCommitted: () => {
        revalidateCalls += 1;
        if (revalidateCalls === 1) throw new Error('transient');
      },
    });

    const res = await handler('robotics', makePostRequest({ expectedUpdatedAt: TOKEN_1 }));
    const json = (await res.json()) as Record<string, unknown>;
    assert.equal(res.status, 200);
    assert.equal(publishCalls, 1);
    assert.equal(revalidateCalls, 2);
    assert.equal(json.cacheRevalidationWarning, undefined);
  });

  it('returns cacheRevalidationWarning after bounded retry without retrying DB unpublish', async () => {
    let unpublishCalls = 0;
    let revalidateCalls = 0;
    const handler = createUnpublishContentApi({
      authorize: async () => {},
      unpublish: async () => {
        unpublishCalls += 1;
        return {
          key: 'robotics',
          status: 'DRAFT',
          publishedAt: null,
          schemaVersion: 1,
          updatedAt: TOKEN_2,
        };
      },
      onCommitted: () => {
        revalidateCalls += 1;
        throw new Error('persistent failure');
      },
    });

    const res = await handler('robotics', makePostRequest({ expectedUpdatedAt: TOKEN_1 }));
    const json = (await res.json()) as Record<string, unknown>;
    assert.equal(res.status, 200);
    assert.equal(json.ok, true);
    assert.equal(json.cacheRevalidationWarning, true);
    assert.equal(unpublishCalls, 1);
    assert.equal(revalidateCalls, 2);
  });

  it('createRevalidateContentApi enforces auth, origin, and supported page keys', async () => {
    let revalidatedKey: string | null = null;
    const denied = createRevalidateContentApi({
      authorize: async () => {
        throw Object.assign(new Error('Forbidden'), { status: 403 });
      },
      revalidate: (k) => {
        revalidatedKey = k;
      },
    });
    const deniedRes = await denied(
      'robotics',
      new Request('https://admin.ariot.test/api/admin/content/robotics/revalidate', {
        method: 'POST',
        headers: { origin: 'https://admin.ariot.test' },
      }),
    );
    assert.equal(deniedRes.status, 500);
    assert.equal(revalidatedKey, null);

    const allowed = createRevalidateContentApi({
      authorize: async () => {},
      revalidate: (k) => {
        revalidatedKey = k;
      },
    });
    const badKeyRes = await allowed(
      'other-page',
      new Request('https://admin.ariot.test/api/admin/content/other-page/revalidate', {
        method: 'POST',
        headers: { origin: 'https://admin.ariot.test' },
      }),
    );
    assert.equal(badKeyRes.status, 404);
    assert.equal(revalidatedKey, null);

    const okRes = await allowed(
      'robotics',
      new Request('https://admin.ariot.test/api/admin/content/robotics/revalidate', {
        method: 'POST',
        headers: { origin: 'https://admin.ariot.test' },
      }),
    );
    assert.equal(okRes.status, 200);
    assert.equal(revalidatedKey, 'robotics');
  });

  it('controller preserves cacheRevalidationWarning across refresh and clears it on retryCacheRevalidation', async () => {
    const doc = getCanonicalRoboticsInitialContent();
    let publishCount = 0;
    let revalidateCount = 0;
    const states: EditorLifecycleState[] = [];

    const api: ContentLifecycleApi = {
      getContent: async () => ({
        key: 'robotics',
        status: 'PUBLISHED',
        schemaVersion: 1,
        draft: doc,
        published: doc,
        publishedAt: TOKEN_2,
        updatedAt: TOKEN_2,
        revisions: [],
      }),
      saveDraft: async () => {
        throw new Error('unused');
      },
      publish: async () => {
        publishCount += 1;
        return {
          key: 'robotics',
          status: 'PUBLISHED',
          schemaVersion: 1,
          publishedAt: TOKEN_2,
          revision: 2,
          updatedAt: TOKEN_2,
          cacheRevalidationWarning: true,
        };
      },
      unpublish: async () => {
        throw new Error('unused');
      },
      restore: async () => {
        throw new Error('unused');
      },
      revalidate: async (key) => {
        revalidateCount += 1;
        return { ok: true, key };
      },
    };

    const controller = createContentLifecycleController({
      pageKey: 'robotics',
      initialDto: {
        key: 'robotics',
        status: 'DRAFT',
        schemaVersion: 1,
        draft: doc,
        published: null,
        publishedAt: null,
        updatedAt: TOKEN_1,
      },
      capabilities: { canWrite: true, canPublish: true, canUnpublish: true, canRestore: true },
      readOnly: false,
      api,
      confirm: () => true,
      onStateChange: (s) => {
        states.push(s);
      },
      onResetKey: () => {},
    });

    await controller.publish();
    assert.equal(publishCount, 1);
    assert.equal(states.at(-1)?.cacheRevalidationWarning, true);
    assert.equal(states.at(-1)?.operation, null);

    await controller.retryCacheRevalidation();
    assert.equal(publishCount, 1);
    assert.equal(revalidateCount, 1);
    assert.equal(states.at(-1)?.cacheRevalidationWarning, false);
    assert.equal(states.at(-1)?.notice, 'Public cache refreshed.');
  });

  it('contentApiClient parses cacheRevalidationWarning and calls revalidate endpoint', async () => {
    const calls: string[] = [];
    const client = createContentApiClient(async (input) => {
      calls.push(input);
      if (input.endsWith('/publish')) {
        return new Response(
          JSON.stringify({
            ok: true,
            key: 'robotics',
            status: 'PUBLISHED',
            schemaVersion: 1,
            publishedAt: TOKEN_2,
            revision: 1,
            updatedAt: TOKEN_2,
            cacheRevalidationWarning: true,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ ok: true, key: 'robotics' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const pub = await client.publish('robotics', TOKEN_1);
    assert.equal(pub.cacheRevalidationWarning, true);
    const rev = await client.revalidate?.('robotics');
    assert.deepEqual(rev, { ok: true, key: 'robotics' });
    assert.deepEqual(calls, [
      '/api/admin/content/robotics/publish',
      '/api/admin/content/robotics/revalidate',
    ]);
  });
});
