import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NextRequest } from 'next/server';
import { createNewsletterCollector } from '@/server/newsletter/collect';
import { createNewsletterHandler } from '@/server/newsletter/handler';

const allowed = () => ({ limited: false, remaining: 9, resetAt: Date.now() + 60000 });
function request(body: unknown) {
  return new NextRequest('https://ariottech.com/api/newsletter', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('collection uses atomic duplicate skipping and keeps original opt-out state', async () => {
  const rows = new Map<string, { status: string; source: string | null }>([
    ['old@example.com', { status: 'UNSUBSCRIBED', source: 'footer' }],
  ]);
  const collect = createNewsletterCollector(async (args) => {
    assert.equal(args.skipDuplicates, true);
    assert.ok(!Array.isArray(args.data));
    const data = args.data;
    if (rows.has(data.email)) return { count: 0 };
    rows.set(data.email, { status: data.status ?? '', source: data.source ?? null });
    return { count: 1 };
  });
  const handler = createNewsletterHandler(collect, allowed);
  for (const email of [' New@Example.COM ', 'new@example.com', 'OLD@example.com']) {
    const res = await handler(request({ email, source: 'blog' }));
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { success: true });
    assert.equal(res.headers.get('cache-control'), 'no-store');
  }
  assert.equal(rows.size, 2);
  assert.deepEqual(rows.get('new@example.com'), { status: 'PENDING', source: 'blog' });
  assert.deepEqual(rows.get('old@example.com'), { status: 'UNSUBSCRIBED', source: 'footer' });
});

test('success waits for persistence and failure does not leak database details', async () => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let settled = false;
  const result = createNewsletterHandler(
    () => pending,
    allowed,
  )(request({ email: 'test@example.com', source: 'blog' })).then((r) => {
    settled = true;
    return r;
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(settled, false);
  release();
  assert.equal((await result).status, 200);
  const failed = await createNewsletterHandler(async () => {
    throw new Error('private connection details');
  }, allowed)(request({ email: 'test@example.com', source: 'blog' }));
  assert.equal(failed.status, 503);
  assert.equal((await failed.text()).includes('private connection details'), false);
});

test('validation, rate limit, malformed JSON, content type and oversized body reject before persistence', async () => {
  let calls = 0;
  const collect = async () => {
    calls++;
  };
  const handle = createNewsletterHandler(collect, allowed);
  for (const body of [
    { email: 'invalid', source: 'blog' },
    { email: 'a@example.com', source: 'blog', status: 'CONFIRMED' },
  ]) {
    assert.equal((await handle(request(body))).status, 422);
  }
  assert.equal(
    (
      await handle(
        new NextRequest('https://ariottech.com/api/newsletter', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{',
        }),
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await handle(
        new NextRequest('https://ariottech.com/api/newsletter', { method: 'POST', body: 'test' }),
      )
    ).status,
    415,
  );
  assert.equal((await handle(request({ email: 'a'.repeat(5000), source: 'blog' }))).status, 413);
  const limited = createNewsletterHandler(collect, () => ({
    limited: true,
    remaining: 0,
    resetAt: Date.now() + 60000,
  }));
  const res = await limited(request({ email: 'a@example.com', source: 'blog' }));
  assert.equal(res.status, 429);
  assert.ok(res.headers.get('retry-after'));
  assert.equal(calls, 0);
});
