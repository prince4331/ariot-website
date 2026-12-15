/** CMS03-C1 service-level authorization and strict-request tests (no DB). */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { PERMISSIONS, ROLE_PERMISSION_SETS, hasPermission } from '@/server/auth/permission-catalog';
import { AuthorizationError } from '@/server/auth/errors';
import { createContentPublisher } from '@/server/admin/content/publish-content-page';
import {
  InvalidContentError,
  UnsupportedPageKeyError,
} from '@/server/admin/content/content-read-errors';
import type { ContentActor } from '@/server/admin/content/content-draft-types';
import type {
  ContentPublishRepository,
  PublishCommand,
} from '@/server/admin/content/content-publish-types';

function authorizeAs(role: keyof typeof ROLE_PERMISSION_SETS) {
  return async (): Promise<ContentActor> => {
    if (!hasPermission(ROLE_PERMISSION_SETS[role], PERMISSIONS.content.publish)) {
      throw new AuthorizationError();
    }
    return { userId: 'admin-1', roles: [role] };
  };
}

function repositoryStub() {
  const commands: PublishCommand[] = [];
  const repository: ContentPublishRepository = {
    async publish(command) {
      commands.push(command);
      return {
        key: command.key,
        status: 'PUBLISHED',
        schemaVersion: 1,
        publishedAt: '2026-02-01T00:00:00.000Z',
        revision: 1,
        updatedAt: '2026-02-01T00:00:00.000Z',
      };
    },
  };
  return { repository, commands };
}

const NOW = new Date('2026-02-01T00:00:00.000Z');
const VALID = { key: 'robotics', expectedUpdatedAt: '2026-01-01T00:00:00.000Z' };

function publisher(role: keyof typeof ROLE_PERMISSION_SETS, store = repositoryStub()) {
  return {
    store,
    publish: createContentPublisher({
      authorize: authorizeAs(role),
      repository: store.repository,
      now: () => NOW,
    }),
  };
}

describe('publish authorization', () => {
  it('SUPER_ADMIN wildcard grants publishing', async () => {
    const { publish, store } = publisher('SUPER_ADMIN');
    const result = await publish(VALID);
    assert.strictEqual(result.revision, 1);
    assert.strictEqual(store.commands.length, 1);
  });

  for (const role of ['CONTENT_ADMIN', 'SUPPORT_ADMIN', 'SALES_ADMIN'] as const) {
    it(`${role} is denied before the store is touched`, async () => {
      const { publish, store } = publisher(role);
      await assert.rejects(publish(VALID), AuthorizationError);
      assert.strictEqual(store.commands.length, 0);
    });
  }
});

describe('publish request validation', () => {
  it('accepts only an allowlisted page key', async () => {
    const { publish, store } = publisher('SUPER_ADMIN');
    await assert.rejects(publish({ ...VALID, key: 'secret' }), UnsupportedPageKeyError);
    assert.strictEqual(store.commands.length, 0);
  });

  it('rejects unknown request fields', async () => {
    const { publish } = publisher('SUPER_ADMIN');
    await assert.rejects(
      publish({ ...VALID, publishedContent: { forged: true } }),
      InvalidContentError,
    );
  });

  it('rejects a malformed concurrency token', async () => {
    const { publish } = publisher('SUPER_ADMIN');
    await assert.rejects(publish({ ...VALID, expectedUpdatedAt: 'soon' }), InvalidContentError);
  });

  it('carries only the validated key, token, and server-derived actor', async () => {
    const { publish, store } = publisher('SUPER_ADMIN');
    await publish(VALID);
    const command = store.commands[0];
    assert.strictEqual(command.key, 'robotics');
    assert.strictEqual(command.expectedUpdatedAt, VALID.expectedUpdatedAt);
    assert.deepStrictEqual(command.actor, { userId: 'admin-1', roles: ['SUPER_ADMIN'] });
    for (const forbidden of ['document', 'publishedContent', 'status', 'revision', 'publishedAt']) {
      assert.ok(!(forbidden in command), `Publish command must not contain ${forbidden}`);
    }
  });
});
