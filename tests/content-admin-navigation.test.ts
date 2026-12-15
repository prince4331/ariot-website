/**
 * CMS04-A permission-aware navigation tests.
 *
 * Runtime tests cover the pure visibility helper with entries mirroring the
 * real admin-nav structure; static checks pin the actual Website Content
 * leaf and the layout→shell→rail permission plumbing. No DB/HTTP/browser:
 * .tsx components cannot be loaded by the node test runner.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LayoutDashboard } from 'lucide-react';
import { ROLE_PERMISSION_SETS } from '@/server/auth/permission-catalog';
import { hasNavPermission, visibleAdminNav } from '@/components/admin/admin-nav-visibility';
import type { AdminNavEntry } from '@/components/admin/admin-nav';

function source(relative: string): string {
  return readFileSync(resolve(process.cwd(), relative), 'utf8');
}

/** Mirrors the real Content group shape (config pinned by static checks). */
function sampleEntries(): AdminNavEntry[] {
  return [
    { kind: 'link', label: 'Overview', href: '/admin', icon: LayoutDashboard },
    {
      kind: 'group',
      label: 'Content',
      icon: LayoutDashboard,
      items: [
        {
          label: 'Website Content',
          href: '/admin/content',
          permission: 'content.read',
          hideWithoutPermission: 'content.read',
        },
        { label: 'Blog & Updates', href: '/admin/blog', permission: 'blog.read' },
      ],
    },
  ];
}

function leafLabels(entries: ReadonlyArray<AdminNavEntry>): string[] {
  const labels: string[] = [];
  for (const entry of entries) {
    if (entry.kind === 'link') labels.push(entry.label);
    else labels.push(...entry.items.map((leaf) => leaf.label));
  }
  return labels;
}

describe('visibleAdminNav (runtime)', () => {
  it('shows Website Content to SUPER_ADMIN (wildcard) and CONTENT_ADMIN', () => {
    for (const role of ['SUPER_ADMIN', 'CONTENT_ADMIN'] as const) {
      const labels = leafLabels(visibleAdminNav(sampleEntries(), ROLE_PERMISSION_SETS[role]));
      assert.ok(labels.includes('Website Content'), role);
      assert.ok(labels.includes('Blog & Updates'), role);
      assert.ok(labels.includes('Overview'), role);
    }
  });

  it('hides Website Content from SUPPORT_ADMIN and SALES_ADMIN only', () => {
    for (const role of ['SUPPORT_ADMIN', 'SALES_ADMIN'] as const) {
      const labels = leafLabels(visibleAdminNav(sampleEntries(), ROLE_PERMISSION_SETS[role]));
      assert.ok(!labels.includes('Website Content'), role);
      // All pre-existing entries/behaviour remain intact.
      assert.ok(labels.includes('Blog & Updates'), role);
      assert.ok(labels.includes('Overview'), role);
    }
  });

  it('fails closed for gated leaves with no permissions', () => {
    const labels = leafLabels(visibleAdminNav(sampleEntries(), []));
    assert.ok(!labels.includes('Website Content'));
    assert.ok(labels.includes('Blog & Updates'));
  });

  it('hasNavPermission honours exact grants and the global wildcard', () => {
    assert.equal(hasNavPermission(['*'], 'content.read'), true);
    assert.equal(hasNavPermission(['content.read'], 'content.read'), true);
    assert.equal(hasNavPermission(['content.write'], 'content.read'), false);
    assert.equal(hasNavPermission([], 'content.read'), false);
  });
});

describe('navigation wiring (static)', () => {
  it('defines the Website Content leaf gated on content.read', () => {
    const nav = source('components/admin/admin-nav.tsx');
    assert.ok(nav.includes("label: 'Website Content'"));
    assert.ok(nav.includes("href: '/admin/content'"));
    assert.ok(nav.includes("hideWithoutPermission: 'content.read'"));
  });

  it('rail filters through visibleAdminNav with server permissions', () => {
    const rail = source('components/admin/admin-nav-rail.tsx');
    assert.ok(rail.includes('visibleAdminNav(adminNav, permissions)'));
    assert.ok(rail.includes('isLeafActive'));
  });

  it('shell and layout plumb server-resolved permissions to the rail', () => {
    assert.ok(source('components/admin/admin-shell.tsx').includes('permissions={user.permissions'));
    assert.ok(source('app/(admin)/layout.tsx').includes('permissions: ctx.permissions'));
  });

  it('keeps active-route highlighting for nested content routes', () => {
    const nav = source('components/admin/admin-nav.tsx');
    // Prefix matching keeps /admin/content/robotics highlighted under the leaf.
    assert.ok(nav.includes('pathname.startsWith(`${href}/`)'));
  });
});
