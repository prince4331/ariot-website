/** CMS04-A capability derivation + display helper tests (pure, no DB). */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { PERMISSIONS, ROLE_PERMISSION_SETS } from '@/server/auth/permission-catalog';
import { SUPPORTED_CONTENT_PAGE_KEYS } from '@/server/admin/content/content-page-keys';
import {
  deriveContentCapabilities,
  isEditorReadOnly,
} from '@/components/admin/content/content-capabilities';
import {
  CONTENT_PAGE_DISPLAY,
  contentStatusMeta,
  formatContentTimestamp,
} from '@/components/admin/content/content-display';

describe('deriveContentCapabilities', () => {
  it('SUPER_ADMIN (wildcard) can do everything', () => {
    const caps = deriveContentCapabilities(ROLE_PERMISSION_SETS.SUPER_ADMIN);
    assert.deepEqual(caps, {
      canRead: true,
      canWrite: true,
      canPublish: true,
      canUnpublish: true,
      canRestore: true,
    });
  });

  it('CONTENT_ADMIN can read+write but not publish/unpublish/restore', () => {
    const caps = deriveContentCapabilities(ROLE_PERMISSION_SETS.CONTENT_ADMIN);
    assert.equal(caps.canRead, true);
    assert.equal(caps.canWrite, true);
    assert.equal(caps.canPublish, false);
    assert.equal(caps.canUnpublish, false);
    assert.equal(caps.canRestore, false);
  });

  for (const role of ['SUPPORT_ADMIN', 'SALES_ADMIN'] as const) {
    it(`${role} has no CMS capabilities`, () => {
      const caps = deriveContentCapabilities(ROLE_PERMISSION_SETS[role]);
      assert.deepEqual(caps, {
        canRead: false,
        canWrite: false,
        canPublish: false,
        canUnpublish: false,
        canRestore: false,
      });
    });
  }

  it('derives from permissions, not role names (custom grants)', () => {
    const publishOnly = deriveContentCapabilities([
      PERMISSIONS.content.read,
      PERMISSIONS.content.publish,
    ]);
    assert.equal(publishOnly.canPublish, true);
    assert.equal(publishOnly.canUnpublish, true);
    assert.equal(publishOnly.canWrite, false);
    assert.equal(publishOnly.canRestore, false);

    const writePublish = deriveContentCapabilities([
      PERMISSIONS.content.write,
      PERMISSIONS.content.publish,
    ]);
    assert.equal(writePublish.canRestore, true);
  });
});

describe('isEditorReadOnly (CMS04-B)', () => {
  it('read-only without content.write regardless of status', () => {
    const caps = deriveContentCapabilities(ROLE_PERMISSION_SETS.CONTENT_ADMIN);
    // CONTENT_ADMIN has write — synthesize a read-only grant instead.
    const readOnlyCaps = deriveContentCapabilities([PERMISSIONS.content.read]);
    assert.equal(isEditorReadOnly(readOnlyCaps, 'DRAFT'), true);
    assert.equal(isEditorReadOnly(readOnlyCaps, 'PUBLISHED'), true);
    assert.equal(isEditorReadOnly(caps, 'DRAFT'), false);
  });

  it('archived pages stay read-only even for writers', () => {
    const caps = deriveContentCapabilities(ROLE_PERMISSION_SETS.SUPER_ADMIN);
    assert.equal(isEditorReadOnly(caps, 'ARCHIVED'), true);
    assert.equal(isEditorReadOnly(caps, 'PUBLISHED'), false);
    assert.equal(isEditorReadOnly(caps, 'DRAFT'), false);
  });
});

describe('content display helpers', () => {
  it('maps every DTO status to an honest label', () => {
    assert.deepEqual(contentStatusMeta('PUBLISHED'), { label: 'Published', variant: 'success' });
    assert.deepEqual(contentStatusMeta('DRAFT'), { label: 'Draft', variant: 'neutral' });
    assert.deepEqual(contentStatusMeta('ARCHIVED'), { label: 'Archived', variant: 'warning' });
  });

  it('formats DTO timestamps and never fabricates a publish date', () => {
    assert.equal(formatContentTimestamp(null), 'Not published yet');
    const formatted = formatContentTimestamp('2026-01-02T03:04:00.000Z');
    assert.ok(formatted.includes('2026'));
    assert.ok(formatted.includes('UTC'));
    assert.ok(!formatted.includes('1970'));
  });

  it('display registry covers exactly the supported page keys', () => {
    assert.deepEqual(Object.keys(CONTENT_PAGE_DISPLAY).sort(), [...SUPPORTED_CONTENT_PAGE_KEYS]);
    assert.equal(CONTENT_PAGE_DISPLAY.robotics.name, 'Robotics & CleanBot');
    assert.equal(CONTENT_PAGE_DISPLAY.robotics.publicUrl, '/robotics');
  });
});
