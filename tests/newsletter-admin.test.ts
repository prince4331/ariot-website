import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AuthenticationError, AuthorizationError } from '@/server/auth/errors';
import { createSubscriberExportHandler } from '@/server/admin/newsletter/export-handler';
import {
  subscriberQuerySchema,
  subscriberWhere,
  subscriberUrl,
  subscribersCsv,
  type SubscriberRow,
} from '@/server/admin/newsletter/query';

const row: SubscriberRow = {
  id: 'test-id',
  email: 'example@example.com',
  source: '=1+1,"quoted"',
  status: 'PENDING',
  createdAt: new Date('2026-12-01T00:00:00Z'),
};
const request = new Request(
  'https://admin.ariottech.com/api/admin/subscribers/export?source=blog&status=PENDING',
);

test('search, status, source and pagination filters are validated and parameterized', () => {
  const query = subscriberQuerySchema.parse({
    q: '  abc%_  ',
    status: 'PENDING',
    source: 'blog',
    page: '2',
  });
  assert.deepEqual(subscriberWhere(query), {
    AND: [
      { email: { contains: 'abc\\%\\_', mode: 'insensitive' } },
      { status: 'PENDING' },
      { source: 'blog' },
    ],
  });
  assert.equal(new URLSearchParams(subscriberUrl(query, 3)).get('page'), '3');
  assert.equal(subscriberQuerySchema.safeParse({ page: '-1' }).success, false);
  assert.equal(subscriberQuerySchema.safeParse({ source: 'unknown' }).success, false);
  assert.equal(subscriberQuerySchema.safeParse({ q: 'x'.repeat(255) }).success, false);
  assert.equal(subscriberQuerySchema.safeParse({ status: 'ADMIN' }).success, false);
});

test('CSV escapes hostile spreadsheet formulas and quotes and never includes database ids', () => {
  const csv = subscribersCsv([row]);
  assert.ok(csv.includes('"\'=1+1,""quoted"""'));
  assert.ok(csv.includes('2026-12-01T00:00:00.000Z'));
  assert.ok(!csv.includes('test-id'));
  assert.ok(
    subscribersCsv([{ ...row, email: '+test@example.com' }]).includes('"\'+test@example.com"'),
  );
});

test('export authorization runs before subscriber queries', async () => {
  for (const error of [new AuthenticationError(), new AuthorizationError()]) {
    let calls = 0;
    const handle = createSubscriberExportHandler({
      authorize: async () => {
        throw error;
      },
      read: async () => {
        calls++;
        return [row];
      },
    });
    const result = await handle(request);
    assert.equal(result.status, error.httpStatus);
    assert.equal(result.headers.get('cache-control'), 'private, no-store');
    assert.equal(calls, 0);
    assert.ok(!(await result.text()).includes(row.email));
  }
});

test('authorized export uses filters, sends an attachment and sanitizes failures', async () => {
  const handle = createSubscriberExportHandler({
    authorize: async () => {},
    read: async (query) => {
      assert.equal(query.source, 'blog');
      assert.equal(query.status, 'PENDING');
      return [row];
    },
  });
  const result = await handle(request);
  assert.equal(result.status, 200);
  assert.match(result.headers.get('content-disposition') ?? '', /attachment/);
  assert.equal(result.headers.get('cache-control'), 'private, no-store');
  assert.ok((await result.text()).includes(row.email));
  const oversized = createSubscriberExportHandler({
    authorize: async () => {},
    read: async () => null,
  });
  assert.equal((await oversized(request)).status, 422);
  const failure = createSubscriberExportHandler({
    authorize: async () => {},
    read: async () => {
      throw new Error('database secret');
    },
  });
  const unavailable = await failure(request);
  assert.equal(unavailable.status, 503);
  assert.ok(!(await unavailable.text()).includes('database secret'));
});
