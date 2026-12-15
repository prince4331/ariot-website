/**
 * tests/content-api-route-security.test.ts — CMS03-D1/D2 static route contract.
 *
 * Complements the mocked API tests: confirms the read/draft routes are thin
 * production wiring and cannot invalidate public caches. Lifecycle route
 * wiring is covered by content-lifecycle-route-security.test.ts (CMS03-D2).
 * Content inspection, no DB and no HTTP server.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function source(relative: string): string {
  return readFileSync(resolve(process.cwd(), relative), 'utf8');
}

const READ_ROUTE = 'app/api/admin/content/[key]/route.ts';
const DRAFT_ROUTE = 'app/api/admin/content/[key]/draft/route.ts';
const CORE = 'server/admin/content/content-api-handlers.ts';
const REQUEST = 'server/admin/content/content-api-request.ts';
const RESPONSE = 'server/admin/content/content-api-response.ts';

describe('route wiring', () => {
  it('wires only the approved read service', () => {
    const code = source(READ_ROUTE);
    assert.ok(code.includes('import { getContentPage }'));
    assert.ok(code.includes('createGetContentApi'));
    assert.ok(!code.includes('prisma'));
    assert.ok(!code.includes('$queryRaw'));
    assert.ok(!code.includes('ContentPageRevision'));
  });

  it('wires only the approved draft service', () => {
    const code = source(DRAFT_ROUTE);
    assert.ok(code.includes('import { saveContentDraft }'));
    assert.ok(code.includes('createSaveContentDraftApi'));
    assert.ok(!code.includes('prisma'));
    assert.ok(!code.includes('$queryRaw'));
    assert.ok(!code.includes('publishedContent'));
    assert.ok(!code.includes('revalidatePath'));
    assert.ok(!code.includes('revalidateTag'));
  });

  it('disables Next caching at the route segment', () => {
    for (const route of [READ_ROUTE, DRAFT_ROUTE]) {
      const code = source(route);
      assert.ok(code.includes("dynamic = 'force-dynamic'"), route);
      assert.ok(code.includes('revalidate = 0'), route);
    }
  });

  it('has no publish, unpublish, or restore endpoint in the D1 scope', () => {
    // Superseded by CMS03-D2: lifecycle endpoints now exist under their own
    // static contract (content-lifecycle-route-security.test.ts). The D1
    // read/draft route files must still not gain lifecycle wiring.
    for (const route of [READ_ROUTE, DRAFT_ROUTE]) {
      const code = source(route);
      assert.ok(!code.includes('publishContentPage'), route);
      assert.ok(!code.includes('restoreContentRevision'), route);
    }
    assert.ok(existsSync(resolve(process.cwd(), 'app/api/admin/content/[key]/publish/route.ts')));
  });
});

describe('request and response safety', () => {
  it('does not invalidate public caches on draft save', () => {
    for (const file of [READ_ROUTE, DRAFT_ROUTE, CORE, REQUEST, RESPONSE]) {
      const code = source(file);
      assert.ok(!code.includes('revalidatePath'), file);
      assert.ok(!code.includes('revalidateTag'), file);
      assert.ok(!code.includes('next/cache'), file);
    }
  });

  it('takes the page key from the route parameter, never the body', () => {
    const code = source(CORE);
    assert.ok(code.includes('save({ ...parsed.data, key })'));
    assert.ok(source(REQUEST).includes('saveContentDraftRequestSchema.omit({ key: true })'));
  });

  it('returns only safe, stable error codes', () => {
    const statements = source(RESPONSE)
      .split('\n')
      .filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line))
      .join('\n');
    assert.ok(!statements.includes('stack'));
    assert.ok(!statements.includes('Prisma'));
    assert.ok(!statements.includes('SQL'));
    assert.ok(statements.includes('private, no-store'));
    assert.ok(statements.includes('CONTENT_INTERNAL_ERROR'));
    assert.ok(statements.includes('CONTENT_ORIGIN_FORBIDDEN'));
  });
});
