/**
 * tests/content-lifecycle-route-security.test.ts — CMS03-D2 static contract.
 *
 * Confirms the lifecycle routes are thin wiring over the approved services,
 * carry the correct authorization preflights, never touch Prisma directly,
 * and never invalidate public caches. Content inspection only: no DB/HTTP.
 * These are mocked/static tests, not real authenticated HTTP integration.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function source(relative: string): string {
  return readFileSync(resolve(process.cwd(), relative), 'utf8');
}

const PUBLISH_ROUTE = 'app/api/admin/content/[key]/publish/route.ts';
const UNPUBLISH_ROUTE = 'app/api/admin/content/[key]/unpublish/route.ts';
const RESTORE_ROUTE = 'app/api/admin/content/[key]/restore/route.ts';
const HANDLERS = 'server/admin/content/content-lifecycle-handlers.ts';
const RESPONSE = 'server/admin/content/content-api-response.ts';
const ALL = [PUBLISH_ROUTE, UNPUBLISH_ROUTE, RESTORE_ROUTE, HANDLERS, RESPONSE];

describe('lifecycle route wiring', () => {
  it('publish route wires only publishContentPage behind content.publish', () => {
    const code = source(PUBLISH_ROUTE);
    assert.ok(code.includes('import { publishContentPage }'));
    assert.ok(code.includes('createPublishContentApi'));
    assert.ok(code.includes('PERMISSIONS.content.publish'));
    assert.ok(!code.includes('unpublishContentPage'));
    assert.ok(!code.includes('restoreContentRevision'));
  });

  it('unpublish route wires only unpublishContentPage behind content.publish', () => {
    const code = source(UNPUBLISH_ROUTE);
    assert.ok(code.includes('import { unpublishContentPage }'));
    assert.ok(code.includes('createUnpublishContentApi'));
    assert.ok(code.includes('PERMISSIONS.content.publish'));
    assert.ok(!code.includes('import { publishContentPage }'));
    assert.ok(!code.includes('$queryRaw'));
  });

  it('restore route requires BOTH write and publish and never publishes', () => {
    const code = source(RESTORE_ROUTE);
    assert.ok(code.includes('import { restoreContentRevision }'));
    assert.ok(code.includes('createRestoreContentApi'));
    assert.ok(code.includes('PERMISSIONS.content.write'));
    assert.ok(code.includes('PERMISSIONS.content.publish'));
    assert.ok(!code.includes('publishContentPage'));
  });

  it('routes exist as POST handlers with caching disabled at the segment', () => {
    for (const route of [PUBLISH_ROUTE, UNPUBLISH_ROUTE, RESTORE_ROUTE]) {
      assert.ok(existsSync(resolve(process.cwd(), route)), route);
      const code = source(route);
      assert.ok(code.includes('export async function POST'), route);
      assert.ok(code.includes("dynamic = 'force-dynamic'"), route);
      assert.ok(code.includes('revalidate = 0'), route);
      assert.ok(code.includes("runtime = 'nodejs'"), route);
    }
  });

  it('has no direct Prisma access in routes or lifecycle handlers', () => {
    for (const file of [...ALL.slice(0, 4)]) {
      const code = source(file);
      assert.ok(!code.includes('prisma'), file);
      assert.ok(!code.includes('$transaction'), file);
      assert.ok(!code.includes('$queryRaw'), file);
    }
  });
});

describe('lifecycle cache and authorization contract', () => {
  it('never invalidates public caches in this phase', () => {
    for (const file of ALL) {
      const code = source(file);
      assert.ok(!code.includes('revalidatePath'), file);
      assert.ok(!code.includes('revalidateTag'), file);
      assert.ok(!code.includes('next/cache'), file);
    }
  });

  it('documents post-commit invalidation for the future public renderer', () => {
    assert.ok(source(HANDLERS).includes('post-commit revalidation'));
    assert.ok(source(RESTORE_ROUTE).includes('post-commit'));
  });

  it('authorizes before consuming the bounded lifecycle body', () => {
    const code = source(HANDLERS);
    assert.ok(code.indexOf('await authorize()') < code.indexOf('await readBoundedJson'));
    assert.ok(code.includes('MAX_LIFECYCLE_BODY_BYTES'));
  });

  it('takes the page key from the route parameter, never the body', () => {
    const code = source(HANDLERS);
    assert.ok(code.includes('...parse(body), key') || code.includes('parse(body), key'));
  });

  it('maps lifecycle domain errors with stable, safe codes', () => {
    const code = source(RESPONSE);
    for (const name of [
      'InvalidMediaReferenceError',
      'ArchivedPageError',
      'NotPublishedError',
      'RevisionNotFoundError',
    ]) {
      assert.ok(code.includes(name), name);
    }
    assert.ok(code.includes('private, no-store'));
    assert.ok(code.includes('CONTENT_INTERNAL_ERROR'));
  });
});
