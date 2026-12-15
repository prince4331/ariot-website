/**
 * CMS04-A static page/component contract (no DB, browser, or HTTP server).
 * Pins server-side enforcement, DTO-driven rendering, module boundaries,
 * and the absence of fake mutation controls in the foundation shell.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

function source(relative: string): string {
  return readFileSync(resolve(process.cwd(), relative), 'utf8');
}

const OVERVIEW_PAGE = 'app/(admin)/admin/content/page.tsx';
const EDITOR_PAGE = 'app/(admin)/admin/content/[key]/page.tsx';
const OVERVIEW = 'components/admin/content/content-overview.tsx';
const EDITOR = 'components/admin/content/content-editor-shell.tsx';
const STATES = 'components/admin/content/content-states.tsx';
const COMPONENTS = [OVERVIEW, EDITOR, STATES];
const PAGES = [OVERVIEW_PAGE, EDITOR_PAGE];

describe('overview page', () => {
  it('loads through the authorized loader over the supported-key registry', () => {
    const code = source(OVERVIEW_PAGE);
    assert.ok(code.includes('loadAdminContentPage'));
    assert.ok(code.includes('SUPPORTED_CONTENT_PAGE_KEYS'));
    assert.ok(code.includes('force-dynamic'));
    assert.ok(code.includes("redirect('/sign-in')"));
  });

  it('performs no mutations and touches no persistence directly', () => {
    const code = source(OVERVIEW_PAGE);
    for (const forbidden of [
      'prisma',
      'saveContentDraft',
      'publishContentPage',
      'restoreContentRevision',
      "'use client'",
    ]) {
      assert.ok(!code.includes(forbidden), forbidden);
    }
  });
});

describe('editor page and shell', () => {
  it('editor page is server-rendered through the loader with capabilities', () => {
    const code = source(EDITOR_PAGE);
    assert.ok(code.includes('loadAdminContentPage'));
    assert.ok(code.includes('deriveContentCapabilities'));
    assert.ok(code.includes('ContentEditorShell'));
    assert.ok(code.includes('ContentStatePanel'));
    assert.ok(!code.includes("'use client'"));
  });

  it('shell embeds the CMS04-B structured editor with all eleven sections', () => {
    const code = source(EDITOR);
    assert.ok(code.includes('RoboticsContentEditor'));
    const state = source('components/admin/content/content-editor-state.ts');
    for (const label of [
      'SEO',
      'Hero',
      'Problem',
      'Solution',
      'Technologies',
      'Flagship Product',
      'Technical Specifications',
      'Milestones',
      'Roadmap',
      'Pilot Program',
      'Future Directions',
    ]) {
      assert.ok(state.includes(label), label);
    }
  });

  it('shell distinguishes draft from published using DTO fields', () => {
    const code = source(EDITOR);
    assert.ok(code.includes('initialDto={dto}'));
    assert.ok(code.includes('ARCHIVED'));
    assert.ok(code.includes('Breadcrumb'));
    const root = source('components/admin/content/content-editor.tsx');
    assert.ok(root.includes('state.publishedAt'));
    assert.ok(root.includes('state.token'));
    assert.ok(root.includes('contentStatusMeta'));
  });
});

describe('all content UI files', () => {
  it('are server components with no client boundary or fake buttons', () => {
    for (const file of [...COMPONENTS, ...PAGES]) {
      const code = source(file);
      assert.ok(!code.includes("'use client'"), file);
      assert.ok(!code.includes('<button'), file);
      assert.ok(!code.includes('prisma'), file);
      assert.ok(!code.includes('content-page-repository'), file);
    }
  });

  it('contains no Save/Publish/Restore/Preview action controls', () => {
    for (const file of [...COMPONENTS, ...PAGES]) {
      const code = source(file);
      assert.ok(!code.includes('>Save<') && !code.includes('Save draft'), file);
      assert.ok(!code.includes('>Publish<') && !code.includes('>Preview<'), file);
      assert.ok(!code.includes('>Restore<'), file);
    }
  });

  it('overview renders DTO metadata instead of fabricated values', () => {
    const code = source(OVERVIEW);
    assert.ok(code.includes('ready.updatedAt'));
    assert.ok(code.includes('ready.publishedAt'));
    assert.ok(code.includes('ready.schemaVersion'));
    assert.ok(code.includes('contentStatusMeta'));
    assert.ok(code.includes('/admin/content/${pageKey}'));
  });

  it('states panel covers every explicit load state', () => {
    const code = source(STATES);
    for (const kind of [
      'unauthorized',
      'unsupported',
      'not_found',
      'unavailable',
      'invalid',
      'error',
    ]) {
      assert.ok(code.includes(`'${kind}'`), kind);
    }
    assert.ok(code.includes('ContentLoadingSkeleton'));
    assert.ok(code.includes('aria-busy'));
  });

  it('loading boundaries exist for overview and editor routes', () => {
    for (const file of [
      'app/(admin)/admin/content/loading.tsx',
      'app/(admin)/admin/content/[key]/loading.tsx',
    ]) {
      assert.ok(existsSync(resolve(process.cwd(), file)), file);
      assert.ok(source(file).includes('ContentLoadingSkeleton'), file);
    }
  });

  it('content component directory contains only foundation + editor modules', () => {
    const files = readdirSync(resolve(process.cwd(), 'components/admin/content'));
    assert.deepEqual([...files].sort(), [
      'content-api-client.ts',
      'content-capabilities.ts',
      'content-display.ts',
      'content-editor-arrays.tsx',
      'content-editor-failures.ts',
      'content-editor-fields.tsx',
      'content-editor-operations.ts',
      'content-editor-sections.tsx',
      'content-editor-shell.tsx',
      'content-editor-state.ts',
      'content-editor-toolbar.tsx',
      'content-editor.tsx',
      'content-lifecycle-controller.ts',
      'content-lifecycle-recovery.ts',
      'content-media-field.tsx',
      'content-media-picker.tsx',
      'content-media-reference.ts',
      'content-overview.tsx',
      'content-preview-model.ts',
      'content-preview.tsx',
      'content-revision-panel.tsx',
      'content-section-flagship.tsx',
      'content-section-pilot-future.tsx',
      'content-section-problem-solution.tsx',
      'content-section-seo-hero.tsx',
      'content-section-specs-milestones-roadmap.tsx',
      'content-section-technologies.tsx',
      'content-states.tsx',
      'content-static-images.ts',
      'use-content-lifecycle.ts',
      'use-unsaved-navigation-guard.ts',
    ]);
  });
});

describe('production loader wiring', () => {
  it('requires content.read and delegates to the approved read service', () => {
    const code = source('server/admin/content/admin-content-page-loader.ts');
    assert.ok(code.includes('PERMISSIONS.content.read'));
    assert.ok(code.includes('getContentPage'));
    assert.ok(code.includes('requirePermission'));
    assert.ok(!code.includes('saveContentDraft'));
    assert.ok(!code.includes('publishContentPage'));
  });
});
