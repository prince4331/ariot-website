/**
 * CMS03-D2 Step 0 origin-policy regressions (mocked API-level).
 * Verifies only the BETTER_AUTH_URL admin origin is trusted for privileged
 * CMS mutations, malformed Origin values fail closed, and a Referer with a
 * legitimate page path on the admin origin still works. No HTTP server/DB.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import {
  ADMIN_ORIGIN,
  assertNoStore,
  BASE,
  json,
  lifecycleRequest,
  makePublish,
  TOKEN,
} from './content-lifecycle-api-fixtures.ts';

describe('origin policy (CMS03-D2 Step 0)', () => {
  const malformedOrigins = [
    'https://user:pass@admin.ariottech.com',
    'https://admin.ariottech.com/admin/content/robotics',
    'https://admin.ariottech.com?next=/admin',
    'https://admin.ariottech.com#frag',
    'null',
    'not-a-url',
  ];
  for (const origin of malformedOrigins) {
    it(`rejects malformed Origin ${origin}`, async () => {
      const { handler, calls } = makePublish();
      const response = await handler(
        'robotics',
        lifecycleRequest('publish', { expectedUpdatedAt: TOKEN }, { origin, cookie: 'session=1' }),
      );
      assert.equal(response.status, 403, origin);
      assert.equal((await json(response)).code, 'CONTENT_ORIGIN_FORBIDDEN');
      assert.deepEqual(calls, []);
      assertNoStore(response);
    });
  }

  it('rejects cross-origin and the distinct public-site origin', async () => {
    for (const origin of ['https://evil.example.com', 'https://ariottech.com']) {
      const { handler, calls } = makePublish();
      const response = await handler(
        'robotics',
        lifecycleRequest('publish', { expectedUpdatedAt: TOKEN }, { origin, cookie: 's=1' }),
      );
      assert.equal(response.status, 403, origin);
      assert.deepEqual(calls, []);
      assertNoStore(response);
    }
  });

  it('accepts a Referer with a legitimate page path on the admin origin', async () => {
    const { handler, calls } = makePublish();
    const req = new Request(`${BASE}/publish`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: 'session=1',
        referer: 'https://admin.ariottech.com/admin/content/robotics?tab=publish',
      },
      body: JSON.stringify({ expectedUpdatedAt: TOKEN }),
    });
    const response = await handler('robotics', req);
    assert.equal(response.status, 200);
    assert.equal(calls.length, 1);
    assertNoStore(response);
  });

  it('rejects a Referer carrying credentials', async () => {
    const { handler, calls } = makePublish();
    const req = new Request(`${BASE}/publish`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: 'session=1',
        referer: 'https://user:pass@admin.ariottech.com/admin/content/robotics',
      },
      body: JSON.stringify({ expectedUpdatedAt: TOKEN }),
    });
    const response = await handler('robotics', req);
    assert.equal(response.status, 403);
    assert.deepEqual(calls, []);
    assertNoStore(response);
  });

  it('production trusts ONLY the BETTER_AUTH_URL admin origin', () => {
    const script = [
      "import { trustedMutationOrigins } from './server/admin/content/content-api-origin.ts';",
      "console.log(JSON.stringify(trustedMutationOrigins('https://serving.example.com')));",
    ].join('\n');
    const output = execFileSync(
      process.execPath,
      [
        '--import',
        './tests/helpers/register-hooks.mjs',
        '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
        '--input-type=module',
        '-e',
        script,
      ],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          NODE_ENV: 'production',
          BETTER_AUTH_URL: 'https://admin.ariottech.com',
          NEXT_PUBLIC_SITE_URL: 'https://ariottech.com',
        },
      },
    );
    const trusted = JSON.parse(output.trim().split('\n').at(-1) ?? '[]') as string[];
    assert.deepEqual(trusted, ['https://admin.ariottech.com']);
    assert.ok(!trusted.includes('https://ariottech.com'));
    assert.ok(!trusted.includes(ADMIN_ORIGIN + ':443'));
  });
});
