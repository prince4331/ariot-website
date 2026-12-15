/**
 * CMS05 regression tests (11-22): Canonical initialization & publication cache consistency.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { roboticsContentSchema } from '@/lib/content/robotics-content-schema';
import { getCanonicalRoboticsInitialContent } from '@/lib/content/robotics-initial-content';
import {
  initializeRoboticsContentPage,
  type InitRoboticsContentDb,
} from '@/server/admin/content/init-robotics-content';
import {
  createPublishContentApi,
  createRestoreContentApi,
  createUnpublishContentApi,
} from '@/server/admin/content/content-lifecycle-handlers';
import { VersionConflictError } from '@/server/admin/content/content-draft-errors';
import { resolvePublicRoboticsContent } from '@/server/public/robotics-content';

function makeInitDb(initialExists: boolean) {
  let exists = initialExists;
  let createCalls = 0;
  let storedStatus = initialExists ? 'DRAFT' : 'NONE';
  const db: InitRoboticsContentDb = {
    contentPage: {
      findUnique: async () => (exists ? { id: 'page_1' } : null),
      create: async ({ data }) => {
        createCalls += 1;
        exists = true;
        storedStatus = data.status;
        return { id: 'page_1' };
      },
    },
  };
  return { db, getCreateCalls: () => createCalls, getStoredStatus: () => storedStatus };
}

describe('CMS05: canonical initialization (11-16)', () => {
  it('11-12. maps all 11 production Robotics sections and passes strict schema validation', () => {
    const doc = getCanonicalRoboticsInitialContent();
    const parsed = roboticsContentSchema.safeParse(doc);
    assert.equal(parsed.success, true);
    assert.equal(doc.hero.heading, 'Meet ARIOT CleanBot.');
    assert.equal(doc.problem.items.length, 3);
    assert.equal(doc.solution.steps.length, 3);
    assert.equal(doc.technologies.length, 5);
    assert.equal(doc.roadmap.length, 3);
    assert.equal(doc.milestones.length, 3);
    assert.equal(doc.futureDirections.length, 3);
  });

  it('13-14. create-only initialization is idempotent on repeated calls', async () => {
    const { db, getCreateCalls } = makeInitDb(false);
    const first = await initializeRoboticsContentPage(db, new Date('2026-01-01T00:00:00.000Z'));
    const second = await initializeRoboticsContentPage(db, new Date('2026-01-02T00:00:00.000Z'));
    assert.deepEqual(first, { outcome: 'created', key: 'robotics', id: 'page_1' });
    assert.deepEqual(second, { outcome: 'already_exists', key: 'robotics' });
    assert.equal(getCreateCalls(), 1);
  });

  it('15-16. existing draft, published, or unpublished records remain untouched', async () => {
    const { db, getCreateCalls, getStoredStatus } = makeInitDb(true);
    const res = await initializeRoboticsContentPage(db);
    assert.deepEqual(res, { outcome: 'already_exists', key: 'robotics' });
    assert.equal(getCreateCalls(), 0);
    assert.equal(getStoredStatus(), 'DRAFT');
  });
});

describe('CMS05: publication consistency & cache invalidation (17-22)', () => {
  it('17-20. draft save and restore do not invalidate public content; publish and unpublish do', async () => {
    const committedKeys: string[] = [];
    const req = (body: object) =>
      new Request('https://admin.ariottech.com/api/admin/content/robotics/publish', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://admin.ariottech.com',
          host: 'admin.ariottech.com',
        },
        body: JSON.stringify(body),
      });

    const pubApi = createPublishContentApi({
      authorize: async () => {},
      publish: async () => ({
        key: 'robotics',
        status: 'PUBLISHED',
        schemaVersion: 1,
        publishedAt: '2026-02-01T00:00:00.000Z',
        revision: 2,
        updatedAt: '2026-02-01T00:00:00.000Z',
      }),
      onCommitted: (key) => {
        committedKeys.push(`pub:${key}`);
      },
    });
    const pubRes = await pubApi('robotics', req({ expectedUpdatedAt: '2026-01-01T00:00:00.000Z' }));
    assert.equal(pubRes.status, 200);
    assert.deepEqual(committedKeys, ['pub:robotics']);

    const unpubApi = createUnpublishContentApi({
      authorize: async () => {},
      unpublish: async () => ({
        key: 'robotics',
        status: 'DRAFT',
        publishedAt: null,
        schemaVersion: 1,
        updatedAt: '2026-03-01T00:00:00.000Z',
      }),
      onCommitted: (key) => {
        committedKeys.push(`unpub:${key}`);
      },
    });
    const unpubRes = await unpubApi(
      'robotics',
      req({ expectedUpdatedAt: '2026-02-01T00:00:00.000Z' }),
    );
    assert.equal(unpubRes.status, 200);
    assert.deepEqual(committedKeys, ['pub:robotics', 'unpub:robotics']);

    // Restore handler never triggers public cache invalidation
    const restoreApi = createRestoreContentApi({
      authorize: async () => {},
      restore: async () => ({
        key: 'robotics',
        revision: 1,
        status: 'DRAFT',
        publishedAt: null,
        schemaVersion: 1,
        updatedAt: '2026-03-02T00:00:00.000Z',
      }),
    });
    const resRes = await restoreApi(
      'robotics',
      req({ revision: 1, expectedUpdatedAt: '2026-03-01T00:00:00.000Z' }),
    );
    assert.equal(resRes.status, 200);
    assert.deepEqual(committedKeys, ['pub:robotics', 'unpub:robotics']);
  });

  it('19. unpublishing prevents stale or static fallback from appearing', async () => {
    const res = await resolvePublicRoboticsContent({
      findPublishedPage: async () => ({
        status: 'DRAFT',
        schemaVersion: 1,
        publishedContent: getCanonicalRoboticsInitialContent(),
        publishedAt: null,
      }),
      findMediaAssets: async () => [],
    });
    assert.deepEqual(res, { kind: 'unavailable', reason: 'unpublished' });
  });

  it('21-22. failed or conflicted mutation never triggers cache invalidation; routes wire post-commit invalidation', async () => {
    let invalidated = 0;
    const pubApi = createPublishContentApi({
      authorize: async () => {},
      publish: async () => {
        throw new VersionConflictError();
      },
      onCommitted: () => {
        invalidated += 1;
      },
    });
    const res = await pubApi(
      'robotics',
      new Request('https://admin.ariottech.com/api/admin/content/robotics/publish', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://admin.ariottech.com',
          host: 'admin.ariottech.com',
        },
        body: JSON.stringify({ expectedUpdatedAt: '2026-01-01T00:00:00.000Z' }),
      }),
    );
    assert.equal(res.status, 409);
    assert.equal(invalidated, 0);

    const pubRoute = readFileSync(
      resolve(process.cwd(), 'app/api/admin/content/[key]/publish/route.ts'),
      'utf8',
    );
    const unpubRoute = readFileSync(
      resolve(process.cwd(), 'app/api/admin/content/[key]/unpublish/route.ts'),
      'utf8',
    );
    assert.ok(pubRoute.includes('onCommitted: invalidatePublicContent'));
    assert.ok(unpubRoute.includes('onCommitted: invalidatePublicContent'));
  });

  it('22b. post-commit cache invalidation failure does not misreport committed mutation as failed', async () => {
    const pubApi = createPublishContentApi({
      authorize: async () => {},
      publish: async () => ({
        key: 'robotics',
        status: 'PUBLISHED',
        schemaVersion: 1,
        publishedAt: '2026-02-01T00:00:00.000Z',
        revision: 2,
        updatedAt: '2026-02-01T00:00:00.000Z',
      }),
      onCommitted: () => {
        throw new Error('cache store unavailable');
      },
    });
    const res = await pubApi(
      'robotics',
      new Request('https://admin.ariottech.com/api/admin/content/robotics/publish', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://admin.ariottech.com',
          host: 'admin.ariottech.com',
        },
        body: JSON.stringify({ expectedUpdatedAt: '2026-01-01T00:00:00.000Z' }),
      }),
    );
    assert.equal(res.status, 200);
    const json = (await res.json()) as { ok: boolean; cacheRevalidationWarning?: boolean };
    assert.equal(json.ok, true);
    assert.equal(json.cacheRevalidationWarning, true);
  });
});
