/** CMS03-C2 service-level authorization and strict-request tests (no DB). */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  PERMISSIONS,
  ROLE_PERMISSION_SETS,
  hasAllPermissions,
} from '@/server/auth/permission-catalog';
import { AuthorizationError } from '@/server/auth/errors';
import { createContentUnpublisher } from '@/server/admin/content/unpublish-content-page';
import { createContentRevisionRestorer } from '@/server/admin/content/restore-content-revision';
import {
  InvalidContentError,
  UnsupportedPageKeyError,
} from '@/server/admin/content/content-read-errors';
import type { ContentActor } from '@/server/admin/content/content-draft-types';
import type {
  ContentRevisionRestoreRepository,
  ContentUnpublishRepository,
  RestoreCommand,
  UnpublishCommand,
} from '@/server/admin/content/content-state-types';

type Role = keyof typeof ROLE_PERMISSION_SETS;

function authorizeAs(role: Role, required: string[]) {
  return async (): Promise<ContentActor> => {
    if (!hasAllPermissions(ROLE_PERMISSION_SETS[role], required)) throw new AuthorizationError();
    return { userId: 'admin-1', roles: [role] };
  };
}

const NOW = new Date('2026-02-01T00:00:00.000Z');
const TOKEN = '2026-01-01T00:00:00.000Z';

function unpublishService(role: Role) {
  const commands: UnpublishCommand[] = [];
  const repository: ContentUnpublishRepository = {
    async unpublish(command) {
      commands.push(command);
      return {
        key: command.key,
        status: 'DRAFT',
        publishedAt: null,
        schemaVersion: 1,
        updatedAt: NOW.toISOString(),
      };
    },
  };
  const run = createContentUnpublisher({
    authorize: authorizeAs(role, [PERMISSIONS.content.publish]),
    repository,
    now: () => NOW,
  });
  return { run, commands };
}

function restoreService(role: Role) {
  const commands: RestoreCommand[] = [];
  const repository: ContentRevisionRestoreRepository = {
    async restore(command) {
      commands.push(command);
      return {
        key: command.key,
        revision: command.revision,
        status: 'PUBLISHED',
        publishedAt: TOKEN,
        schemaVersion: 1,
        updatedAt: NOW.toISOString(),
      };
    },
  };
  const run = createContentRevisionRestorer({
    authorize: authorizeAs(role, [PERMISSIONS.content.write, PERMISSIONS.content.publish]),
    repository,
    now: () => NOW,
  });
  return { run, commands };
}

describe('unpublish authorization', () => {
  it('SUPER_ADMIN may unpublish', async () => {
    const { run, commands } = unpublishService('SUPER_ADMIN');
    const result = await run({ key: 'robotics', expectedUpdatedAt: TOKEN });
    assert.strictEqual(result.status, 'DRAFT');
    assert.strictEqual(commands.length, 1);
  });

  for (const role of ['CONTENT_ADMIN', 'SUPPORT_ADMIN', 'SALES_ADMIN'] as const) {
    it(`${role} is denied before the store is touched`, async () => {
      const { run, commands } = unpublishService(role);
      await assert.rejects(run({ key: 'robotics', expectedUpdatedAt: TOKEN }), AuthorizationError);
      assert.strictEqual(commands.length, 0);
    });
  }
});

describe('restoration authorization requires BOTH permissions', () => {
  it('SUPER_ADMIN may restore', async () => {
    const { run, commands } = restoreService('SUPER_ADMIN');
    const result = await run({ key: 'robotics', revision: 1, expectedUpdatedAt: TOKEN });
    assert.strictEqual(result.revision, 1);
    assert.strictEqual(commands.length, 1);
  });

  for (const role of ['CONTENT_ADMIN', 'SUPPORT_ADMIN', 'SALES_ADMIN'] as const) {
    it(`${role} lacks write + publish and is denied`, async () => {
      const { run, commands } = restoreService(role);
      await assert.rejects(
        run({ key: 'robotics', revision: 1, expectedUpdatedAt: TOKEN }),
        AuthorizationError,
      );
      assert.strictEqual(commands.length, 0);
    });
  }
});

describe('strict state requests', () => {
  it('rejects unsupported keys and unknown fields', async () => {
    const unpublish = unpublishService('SUPER_ADMIN');
    await assert.rejects(
      unpublish.run({ key: 'secret', expectedUpdatedAt: TOKEN }),
      UnsupportedPageKeyError,
    );
    await assert.rejects(
      unpublish.run({ key: 'robotics', expectedUpdatedAt: TOKEN, status: 'DRAFT' }),
      InvalidContentError,
    );
    const restore = restoreService('SUPER_ADMIN');
    await assert.rejects(
      restore.run({ key: 'secret', revision: 1, expectedUpdatedAt: TOKEN }),
      UnsupportedPageKeyError,
    );
    await assert.rejects(
      restore.run({ key: 'robotics', revision: 1, expectedUpdatedAt: TOKEN, content: {} }),
      InvalidContentError,
    );
  });

  it('rejects malformed tokens and invalid revision numbers', async () => {
    const unpublish = unpublishService('SUPER_ADMIN');
    await assert.rejects(
      unpublish.run({ key: 'robotics', expectedUpdatedAt: 'yesterday' }),
      InvalidContentError,
    );
    const restore = restoreService('SUPER_ADMIN');
    for (const revision of [0, -1, 1.5]) {
      await assert.rejects(
        restore.run({ key: 'robotics', revision, expectedUpdatedAt: TOKEN }),
        InvalidContentError,
      );
    }
  });
});
