/**
 * tests/content-page-read.test.ts — CMS03-B1 secure content read foundation.
 *
 * Dependency-injected unit tests: no DB, no Next.js runtime, no module mocks.
 * Run:
 *   node --import ./tests/helpers/register-hooks.mjs \
 *        --disable-warning=MODULE_TYPELESS_PACKAGE_JSON \
 *        --test tests/content-page-read.test.ts
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { PERMISSIONS, ROLE_PERMISSION_SETS, hasPermission } from '@/server/auth/permission-catalog';
import { AuthorizationError } from '@/server/auth/errors';
import { createContentPageReader } from '@/server/admin/content/get-content-page';
import {
  ContentPageNotFoundError,
  ContentStoreUnavailableError,
  InvalidContentError,
  UnsupportedPageKeyError,
} from '@/server/admin/content/content-read-errors';
import type {
  AuthorizeFn,
  ContentPageRecord,
  ContentPageRepository,
  ContentRevisionRecord,
} from '@/server/admin/content/content-read-types';
import { ROBOTICS_CONTENT_SCHEMA_VERSION } from '@/lib/content/robotics-content-schema';
import { validDocument } from './robotics-content-fixtures.ts';

type Role = keyof typeof ROLE_PERMISSION_SETS;

function authorizeAs(role: Role): AuthorizeFn {
  const granted = ROLE_PERMISSION_SETS[role];
  return async () => {
    if (!hasPermission(granted, PERMISSIONS.content.read)) throw new AuthorizationError();
  };
}

function validRecord(overrides: Partial<ContentPageRecord> = {}): ContentPageRecord {
  return {
    key: 'robotics',
    status: 'PUBLISHED',
    schemaVersion: ROBOTICS_CONTENT_SCHEMA_VERSION,
    draftContent: validDocument(),
    publishedContent: validDocument(),
    publishedAt: new Date('2026-01-02T00:00:00.000Z'),
    updatedAt: new Date('2026-01-03T00:00:00.000Z'),
    ...overrides,
  };
}

const REVISIONS: ContentRevisionRecord[] = [
  {
    revision: 1,
    publishedAt: new Date('2026-01-01T00:00:00.000Z'),
    publishedBy: 'user_admin_seed',
  },
  {
    revision: 2,
    publishedAt: new Date('2026-01-02T00:00:00.000Z'),
    publishedBy: null,
  },
];

function repositoryWith(page: ContentPageRecord | null, revisions: ContentRevisionRecord[] = []) {
  let findCalls = 0;
  let revisionCalls = 0;
  const repository: ContentPageRepository = {
    async findPage() {
      findCalls += 1;
      return page;
    },
    async listRevisionMetadata() {
      revisionCalls += 1;
      return revisions;
    },
  };
  return {
    repository,
    findCalls: () => findCalls,
    revisionCalls: () => revisionCalls,
  };
}

describe('authorized access', () => {
  for (const role of ['SUPER_ADMIN', 'CONTENT_ADMIN'] as const) {
    it(`${role} can read the robotics page`, async () => {
      const store = repositoryWith(validRecord());
      const read = createContentPageReader({
        authorize: authorizeAs(role),
        repository: store.repository,
      });

      const dto = await read({ key: 'robotics' });

      assert.strictEqual(dto.key, 'robotics');
      assert.strictEqual(dto.status, 'PUBLISHED');
      assert.strictEqual(dto.schemaVersion, ROBOTICS_CONTENT_SCHEMA_VERSION);
      assert.deepStrictEqual(dto.draft, validDocument());
      assert.deepStrictEqual(dto.published, validDocument());
      assert.strictEqual(dto.publishedAt, '2026-01-02T00:00:00.000Z');
      assert.strictEqual(dto.updatedAt, '2026-01-03T00:00:00.000Z');
      assert.strictEqual(store.findCalls(), 1);
      assert.strictEqual(store.revisionCalls(), 0);
    });
  }
});

describe('denied access', () => {
  for (const role of ['SUPPORT_ADMIN', 'SALES_ADMIN'] as const) {
    it(`${role} cannot access the content CMS or its drafts`, async () => {
      const store = repositoryWith(validRecord(), REVISIONS);
      const read = createContentPageReader({
        authorize: authorizeAs(role),
        repository: store.repository,
      });

      await assert.rejects(read({ key: 'robotics', includeRevisions: true }), AuthorizationError);
      assert.strictEqual(store.findCalls(), 0, 'store must not be queried after denial');
      assert.strictEqual(store.revisionCalls(), 0, 'revision history must not be queried');
    });
  }
});

describe('page key allowlist and not-found handling', () => {
  it('rejects an unsupported page key before touching the store', async () => {
    const store = repositoryWith(validRecord());
    const read = createContentPageReader({
      authorize: authorizeAs('SUPER_ADMIN'),
      repository: store.repository,
    });
    await assert.rejects(read({ key: '../secret' }), UnsupportedPageKeyError);
    assert.strictEqual(store.findCalls(), 0);
  });

  it('reports a missing page explicitly', async () => {
    const store = repositoryWith(null);
    const read = createContentPageReader({
      authorize: authorizeAs('CONTENT_ADMIN'),
      repository: store.repository,
    });
    await assert.rejects(read({ key: 'robotics' }), ContentPageNotFoundError);
  });
});

describe('stored document validation', () => {
  it('accepts a valid draft and a valid published document', async () => {
    const store = repositoryWith(validRecord());
    const read = createContentPageReader({
      authorize: authorizeAs('CONTENT_ADMIN'),
      repository: store.repository,
    });
    const dto = await read({ key: 'robotics' });
    assert.strictEqual(dto.draft.schemaVersion, ROBOTICS_CONTENT_SCHEMA_VERSION);
    assert.strictEqual(dto.published?.schemaVersion, ROBOTICS_CONTENT_SCHEMA_VERSION);
  });

  it('rejects malformed stored JSON without substituting fallback content', async () => {
    const store = repositoryWith(validRecord({ draftContent: { schemaVersion: 1 } }));
    const read = createContentPageReader({
      authorize: authorizeAs('SUPER_ADMIN'),
      repository: store.repository,
    });
    await assert.rejects(read({ key: 'robotics' }), InvalidContentError);
  });

  it('rejects a non-object stored document', async () => {
    const store = repositoryWith(validRecord({ draftContent: 'not a document' }));
    const read = createContentPageReader({
      authorize: authorizeAs('SUPER_ADMIN'),
      repository: store.repository,
    });
    await assert.rejects(read({ key: 'robotics' }), InvalidContentError);
  });

  it('rejects an unsupported row schemaVersion', async () => {
    const store = repositoryWith(validRecord({ schemaVersion: 2 }));
    const read = createContentPageReader({
      authorize: authorizeAs('SUPER_ADMIN'),
      repository: store.repository,
    });
    await assert.rejects(read({ key: 'robotics' }), InvalidContentError);
  });

  it('rejects an unsupported document schemaVersion', async () => {
    const document = { ...validDocument(), schemaVersion: 99 };
    const store = repositoryWith(validRecord({ draftContent: document }));
    const read = createContentPageReader({
      authorize: authorizeAs('SUPER_ADMIN'),
      repository: store.repository,
    });
    await assert.rejects(read({ key: 'robotics' }), InvalidContentError);
  });

  it('rejects an unknown status value', async () => {
    const store = repositoryWith(validRecord({ status: 'MYSTERY' }));
    const read = createContentPageReader({
      authorize: authorizeAs('SUPER_ADMIN'),
      repository: store.repository,
    });
    await assert.rejects(read({ key: 'robotics' }), InvalidContentError);
  });
});

describe('revision metadata exposure', () => {
  it('omits revisions unless explicitly requested', async () => {
    const store = repositoryWith(validRecord(), REVISIONS);
    const read = createContentPageReader({
      authorize: authorizeAs('CONTENT_ADMIN'),
      repository: store.repository,
    });
    const dto = await read({ key: 'robotics' });
    assert.strictEqual(dto.revisions, undefined);
    assert.strictEqual(store.revisionCalls(), 0);
  });

  it('exposes only metadata when requested', async () => {
    const store = repositoryWith(validRecord(), REVISIONS);
    const read = createContentPageReader({
      authorize: authorizeAs('CONTENT_ADMIN'),
      repository: store.repository,
    });
    const dto = await read({ key: 'robotics', includeRevisions: true });
    assert.strictEqual(store.revisionCalls(), 1);
    assert.deepStrictEqual(dto.revisions, [
      {
        revision: 1,
        publishedAt: '2026-01-01T00:00:00.000Z',
        publishedBy: 'user_admin_seed',
      },
      { revision: 2, publishedAt: '2026-01-02T00:00:00.000Z', publishedBy: null },
    ]);
    for (const revision of dto.revisions ?? []) {
      assert.ok(!('content' in revision), 'revision content must never be returned');
    }
  });
});

describe('store failures', () => {
  it('fails closed when the store query throws', async () => {
    const store = repositoryWith(validRecord());
    store.repository.findPage = async () => {
      throw new Error('relation "ContentPage" does not exist');
    };
    const read = createContentPageReader({
      authorize: authorizeAs('SUPER_ADMIN'),
      repository: store.repository,
    });
    await assert.rejects(read({ key: 'robotics' }));
  });

  it('propagates ContentStoreUnavailableError unchanged', async () => {
    const store = repositoryWith(validRecord());
    store.repository.findPage = async () => {
      throw new ContentStoreUnavailableError();
    };
    const read = createContentPageReader({
      authorize: authorizeAs('SUPER_ADMIN'),
      repository: store.repository,
    });
    await assert.rejects(read({ key: 'robotics' }), ContentStoreUnavailableError);
  });
});
