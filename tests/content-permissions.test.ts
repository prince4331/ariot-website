/**
 * tests/content-permissions.test.ts — CMS03-A.
 *
 * Pure RBAC contract tests for the admin content CMS. No database, no API.
 * Run:
 *   node --experimental-strip-types --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test tests/content-permissions.test.ts
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  GLOBAL_WILDCARD,
  PERMISSIONS,
  ROLE_PERMISSION_SETS,
  WILDCARD_EXPANSION,
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
} from '../server/auth/permission-catalog.ts';

/** Exact role assignments as they stood before CMS03-A. */
const PRE_CMS03A = {
  SUPER_ADMIN: ['*'],
  CONTENT_ADMIN: [
    'blog.read',
    'blog.write',
    'categories.read',
    'categories.write',
    'inventory.read',
    'media.read',
    'media.write',
    'products.read',
    'products.write',
    'support_article.read',
    'support_article.write',
  ],
  SUPPORT_ADMIN: [
    'customer.read',
    'media.read',
    'media.write',
    'order.read',
    'products.read',
    'support_article.read',
    'support_article.write',
    'ticket.read',
    'ticket.reply',
  ],
  SALES_ADMIN: [
    'analytics.sales.read',
    'customer.read',
    'customer.write',
    'inventory.read',
    'order.read',
    'order.refund',
    'order.transition',
    'products.read',
    'quote.read',
    'quote.respond',
    'ticket.read',
  ],
} as const;

const CONTENT_KEYS = [
  PERMISSIONS.content.read,
  PERMISSIONS.content.write,
  PERMISSIONS.content.publish,
] as const;

function permsFor(role: keyof typeof ROLE_PERMISSION_SETS): readonly string[] {
  return ROLE_PERMISSION_SETS[role];
}

describe('content permission catalog', () => {
  it('declares exactly three explicit content permissions', () => {
    assert.deepStrictEqual([...CONTENT_KEYS], ['content.read', 'content.write', 'content.publish']);
  });

  it('does not declare a content namespace wildcard', () => {
    for (const group of Object.values(PERMISSIONS)) {
      for (const value of Object.values(group)) {
        assert.ok(!value.endsWith('.*'), `Namespace wildcard in catalog: ${value}`);
      }
    }
  });
});

describe('SUPER_ADMIN content access', () => {
  it('holds only the global wildcard', () => {
    assert.deepStrictEqual([...permsFor('SUPER_ADMIN')], [GLOBAL_WILDCARD]);
  });

  it('global wildcard grants every content permission individually', () => {
    for (const permission of CONTENT_KEYS) {
      assert.strictEqual(hasPermission(permsFor('SUPER_ADMIN'), permission), true);
    }
  });

  it('global wildcard grants read + write + publish together', () => {
    assert.strictEqual(hasAllPermissions(permsFor('SUPER_ADMIN'), [...CONTENT_KEYS]), true);
  });
});

describe('CONTENT_ADMIN content access', () => {
  const granted = permsFor('CONTENT_ADMIN');

  it('can read content', () => {
    assert.strictEqual(hasPermission(granted, PERMISSIONS.content.read), true);
  });

  it('can write content', () => {
    assert.strictEqual(hasPermission(granted, PERMISSIONS.content.write), true);
  });

  it('satisfies read + write together', () => {
    assert.strictEqual(
      hasAllPermissions(granted, [PERMISSIONS.content.read, PERMISSIONS.content.write]),
      true,
    );
  });

  it('cannot publish — publish and unpublish require content.publish', () => {
    assert.strictEqual(hasPermission(granted, PERMISSIONS.content.publish), false);
    assert.strictEqual(
      hasAllPermissions(granted, [
        PERMISSIONS.content.read,
        PERMISSIONS.content.write,
        PERMISSIONS.content.publish,
      ]),
      false,
    );
    assert.strictEqual(hasAnyPermission(granted, [PERMISSIONS.content.publish]), false);
  });
});

describe('non-content roles are denied the content CMS', () => {
  for (const role of ['SUPPORT_ADMIN', 'SALES_ADMIN'] as const) {
    it(`${role} has no content.read / content.write / content.publish`, () => {
      const granted = permsFor(role);
      for (const permission of CONTENT_KEYS) {
        assert.strictEqual(hasPermission(granted, permission), false, `${role}: ${permission}`);
      }
      assert.strictEqual(hasAnyPermission(granted, [...CONTENT_KEYS]), false);
      assert.strictEqual(hasAllPermissions(granted, [PERMISSIONS.content.read]), false);
    });
  }
});

describe('no namespace wildcard is accepted', () => {
  it('content.* does not satisfy content.read or content.publish', () => {
    assert.strictEqual(hasPermission(['content.*'], PERMISSIONS.content.read), false);
    assert.strictEqual(hasPermission(['content.*'], PERMISSIONS.content.publish), false);
    assert.strictEqual(hasAllPermissions(['content.*'], [PERMISSIONS.content.read]), false);
    assert.strictEqual(hasAnyPermission(['content.*'], [...CONTENT_KEYS]), false);
  });

  it('no role set contains a content.* wildcard', () => {
    for (const [role, granted] of Object.entries(ROLE_PERMISSION_SETS)) {
      assert.ok(
        !(granted as readonly string[]).some((p) => p.startsWith('content.') && p.endsWith('.*')),
        `${role} contains a content namespace wildcard`,
      );
    }
  });

  it('WILDCARD_EXPANSION does not register content.*', () => {
    assert.strictEqual(Object.hasOwn(WILDCARD_EXPANSION, 'content.*'), false);
  });
});

describe('existing role permissions are preserved', () => {
  it('SUPER_ADMIN, SUPPORT_ADMIN and SALES_ADMIN sets are unchanged', () => {
    assert.deepStrictEqual([...permsFor('SUPER_ADMIN')], [...PRE_CMS03A.SUPER_ADMIN]);
    assert.deepStrictEqual([...permsFor('SUPPORT_ADMIN')], [...PRE_CMS03A.SUPPORT_ADMIN]);
    assert.deepStrictEqual([...permsFor('SALES_ADMIN')], [...PRE_CMS03A.SALES_ADMIN]);
  });

  it('CONTENT_ADMIN gains only content.read and content.write', () => {
    const expected: string[] = [
      ...PRE_CMS03A.CONTENT_ADMIN.slice(0, 4),
      PERMISSIONS.content.read,
      PERMISSIONS.content.write,
      ...PRE_CMS03A.CONTENT_ADMIN.slice(4),
    ];
    assert.deepStrictEqual([...permsFor('CONTENT_ADMIN')], expected);
    assert.ok(!expected.includes(PERMISSIONS.content.publish));
  });
});
