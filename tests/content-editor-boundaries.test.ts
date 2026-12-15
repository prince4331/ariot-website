/**
 * CMS04-B static boundary contract: client/server isolation, no storage,
 * no network mutations, no persistence controls, section coverage.
 * Behavioral coverage lives in the state/validation/media suites.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function source(relative: string): string {
  return readFileSync(resolve(process.cwd(), relative), 'utf8');
}

const CLIENT_FILES = [
  'components/admin/content/content-editor.tsx',
  'components/admin/content/content-editor-fields.tsx',
  'components/admin/content/content-editor-arrays.tsx',
  'components/admin/content/content-editor-sections.tsx',
  'components/admin/content/content-editor-toolbar.tsx',
  'components/admin/content/content-preview.tsx',
  'components/admin/content/content-revision-panel.tsx',
  'components/admin/content/content-media-field.tsx',
  'components/admin/content/content-media-picker.tsx',
  'components/admin/content/content-section-seo-hero.tsx',
  'components/admin/content/content-section-problem-solution.tsx',
  'components/admin/content/content-section-technologies.tsx',
  'components/admin/content/content-section-flagship.tsx',
  'components/admin/content/content-section-specs-milestones-roadmap.tsx',
  'components/admin/content/content-section-pilot-future.tsx',
  'components/admin/content/use-unsaved-navigation-guard.ts',
  'components/admin/content/use-content-lifecycle.ts',
];

const PURE_FILES = [
  'components/admin/content/content-editor-state.ts',
  'components/admin/content/content-editor-operations.ts',
  'components/admin/content/content-preview-model.ts',
  'components/admin/content/content-api-client.ts',
  'components/admin/content/content-media-reference.ts',
  'components/admin/content/content-static-images.ts',
];

// The API client is the ONLY editor module allowed to issue CMS mutations.
const MUTATING_FILE = 'components/admin/content/content-api-client.ts';

describe('client/server module boundaries', () => {
  it('client editor files never import server-only modules', () => {
    for (const file of [...CLIENT_FILES, ...PURE_FILES]) {
      const imports = source(file)
        .split('\n')
        .filter(
          (line) => line.trim().startsWith('import') && !line.trim().startsWith('import type'),
        )
        .join('\n');
      assert.ok(!imports.includes('@/server/'), file);
      assert.ok(!imports.includes('server/db'), file);
      assert.ok(!imports.includes('server/auth/permissions'), file);
      assert.ok(!imports.includes('node:fs'), file);
      assert.ok(!imports.includes('prisma'), file);
    }
  });

  it('client components are marked use client; pure helpers are not', () => {
    for (const file of CLIENT_FILES) {
      assert.ok(source(file).includes("'use client'"), file);
    }
    for (const file of PURE_FILES) {
      assert.ok(!source(file).includes("'use client'"), file);
    }
  });

  it('editor shell remains a server component embedding the client editor', () => {
    const shell = source('components/admin/content/content-editor-shell.tsx');
    assert.ok(!shell.includes("'use client'"));
    assert.ok(shell.includes('RoboticsContentEditor'));
    assert.ok(shell.includes('isEditorReadOnly'));
  });
});

describe('no persistence, storage, or network mutation in CMS04-B', () => {
  it('no local/session storage anywhere in the editor', () => {
    for (const file of [...CLIENT_FILES, ...PURE_FILES]) {
      const code = source(file);
      assert.ok(!code.includes('localStorage'), file);
      assert.ok(!code.includes('sessionStorage'), file);
    }
  });

  it('only the API client mutates; the picker only GETs media search', () => {
    for (const file of [...CLIENT_FILES, ...PURE_FILES]) {
      if (file === MUTATING_FILE) continue;
      const code = source(file);
      assert.ok(!code.includes("method: 'POST'") && !code.includes('method: "POST"'), file);
      assert.ok(!code.includes("method: 'PUT'") && !code.includes("method: 'PATCH'"), file);
      assert.ok(!code.includes("method: 'DELETE'"), file);
    }
    const picker = source('components/admin/content/content-media-picker.tsx');
    assert.ok(picker.includes('/api/admin/media/search'));
    assert.ok(!picker.includes('method:'));
    const apiClient = source(MUTATING_FILE);
    for (const contract of [
      "jsonInit('PUT'",
      "jsonInit('POST'",
      '/draft',
      '/publish',
      '/unpublish',
      '/restore',
      'includeRevisions=true',
    ]) {
      assert.ok(apiClient.includes(contract), contract);
    }
  });

  it('no save/publish/restore service imports or controls', () => {
    for (const file of [...CLIENT_FILES, ...PURE_FILES]) {
      const code = source(file);
      assert.ok(!code.includes('saveContentDraft'), file);
      assert.ok(!code.includes('publishContentPage'), file);
      assert.ok(!code.includes('restoreContentRevision'), file);
      assert.ok(!code.includes('unpublishContentPage'), file);
    }
    const editor = source('components/admin/content/content-editor.tsx');
    assert.ok(editor.includes('useContentLifecycle'));
    assert.ok(
      source('components/admin/content/use-content-lifecycle.ts').includes('window.confirm'),
    );
    assert.ok(
      editor.includes('useUnsavedNavigationGuard') ||
        source('components/admin/content/use-content-lifecycle.ts').includes(
          'useUnsavedNavigationGuard(dirty',
        ),
    );
    assert.ok(
      source('components/admin/content/use-unsaved-navigation-guard.ts').includes('beforeunload'),
    );
  });
});

describe('section coverage (all 11 CMS01 sections)', () => {
  const SECTION_FILES = [
    'content-section-seo-hero.tsx',
    'content-section-problem-solution.tsx',
    'content-section-technologies.tsx',
    'content-section-flagship.tsx',
    'content-section-specs-milestones-roadmap.tsx',
    'content-section-pilot-future.tsx',
  ];

  it('section editor files exist for every section', () => {
    for (const name of SECTION_FILES) {
      assert.ok(existsSync(resolve(process.cwd(), 'components/admin/content', name)), name);
    }
  });

  it('editor state declares all eleven sections in schema order', () => {
    const state = source('components/admin/content/content-editor-state.ts');
    for (const id of [
      "'seo'",
      "'hero'",
      "'problem'",
      "'solution'",
      "'technologies'",
      "'flagship'",
      "'technicalSpecs'",
      "'milestones'",
      "'roadmap'",
      "'pilot'",
      "'futureDirections'",
    ]) {
      assert.ok(state.includes(id), id);
    }
  });

  it('editor root renders every section editor', () => {
    const editor = source('components/admin/content/content-editor-sections.tsx');
    for (const component of [
      'SeoSectionEditor',
      'HeroSectionEditor',
      'ProblemSectionEditor',
      'SolutionSectionEditor',
      'TechnologiesSectionEditor',
      'FlagshipSectionEditor',
      'SpecsSectionEditor',
      'MilestonesSectionEditor',
      'RoadmapSectionEditor',
      'PilotSectionEditor',
      'FutureDirectionsSectionEditor',
    ]) {
      assert.ok(editor.includes(component), component);
    }
  });
});
