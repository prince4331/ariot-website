/**
 * CMS04-C navigation-guard decisions + Draft Preview model tests.
 * Pure logic only — no browser interaction is claimed from these.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  handleBeforeUnload,
  shouldBlockNavigation,
} from '@/components/admin/content/use-unsaved-navigation-guard';
import {
  buildPreviewSections,
  previewImage,
} from '@/components/admin/content/content-preview-model';
import { canSwitchMediaKind } from '@/components/admin/content/content-media-reference';
import { validDocument } from './robotics-content-fixtures.ts';

function source(relative: string): string {
  return readFileSync(resolve(process.cwd(), relative), 'utf8');
}

describe('unsaved navigation decisions', () => {
  it('dirty + unconfirmed blocks; confirmed or clean never blocks', () => {
    assert.equal(shouldBlockNavigation(true, false), true);
    assert.equal(shouldBlockNavigation(true, true), false);
    assert.equal(shouldBlockNavigation(false, false), false);
    assert.equal(shouldBlockNavigation(false, true), false);
  });

  it('beforeunload handler only intervenes while dirty', () => {
    let prevented = 0;
    const event = {
      preventDefault: () => {
        prevented += 1;
      },
      returnValue: '',
    };
    handleBeforeUnload(event, false);
    assert.equal(prevented, 0);
    handleBeforeUnload(event, true);
    assert.equal(prevented, 1);
    assert.equal(event.returnValue, '');
  });

  it('hook wires click capture, popstate sentinel, beforeunload, and sign-out submit', () => {
    const code = source('components/admin/content/use-unsaved-navigation-guard.ts');
    assert.ok(code.includes("addEventListener('click'"));
    assert.ok(code.includes("addEventListener('popstate'"));
    assert.ok(code.includes("addEventListener('beforeunload'"));
    assert.ok(code.includes("addEventListener('submit'"));
    assert.ok(code.includes('pushState'));
    assert.ok(code.includes('window.confirm'));
    assert.ok(!code.includes('localStorage'));
  });

  it('admin shell marks the sign-out form for the guard', () => {
    assert.ok(source('components/admin/admin-shell.tsx').includes('data-cms-sign-out'));
  });
});

describe('draft preview model', () => {
  it('builds all eleven sections from the current editable document', () => {
    const doc = validDocument();
    doc.hero.heading = 'Preview heading from editable doc';
    const sections = buildPreviewSections(doc);
    assert.equal(sections.length, 11);
    assert.deepEqual(
      sections.map((s) => s.id),
      [
        'seo',
        'hero',
        'problem',
        'solution',
        'technologies',
        'flagship',
        'technicalSpecs',
        'milestones',
        'roadmap',
        'pilot',
        'futureDirections',
      ],
    );
    const hero = sections.find((s) => s.id === 'hero');
    assert.ok(hero?.lines.includes('Preview heading from editable doc'));
  });

  it('marks unsafe CTA destinations invalid and safe ones valid', () => {
    const doc = validDocument();
    doc.hero.ctas[0] = { label: 'Evil', href: 'https://evil.example.com' };
    const hero = buildPreviewSections(doc).find((s) => s.id === 'hero');
    assert.equal(hero?.ctas[0]?.valid, false);
    assert.equal(hero?.ctas[1]?.valid, true);
  });

  it('identifies approved static images and unavailable uploaded previews', () => {
    const doc = validDocument();
    const staticImage = previewImage(doc.seo.ogImage);
    const uploaded = previewImage(doc.flagship.image);
    // Fixture flagship is media-asset; seo may be either kind.
    if (staticImage.kind === 'static') {
      assert.equal(staticImage.available, true);
    }
    if (uploaded.kind === 'media-asset') {
      assert.equal(uploaded.available, false);
      assert.equal(uploaded.mediaId, 'media_cleanbot_hero_01');
    }
    const unapproved = previewImage({
      kind: 'static',
      src: '/media/other/nope.webp',
      alt: 'Some descriptive alt text',
    });
    assert.deepEqual(unapproved, {
      kind: 'static',
      src: '/media/other/nope.webp',
      alt: 'Some descriptive alt text',
      available: false,
    });
  });

  it('preview component renders through React text only (no HTML injection)', () => {
    const code = source('components/admin/content/content-preview.tsx');
    assert.ok(!code.includes('dangerouslySetInnerHTML'));
    assert.ok(code.includes('Draft Preview'));
    assert.ok(code.includes('buildPreviewSections'));
  });
});

describe('media kind switching guard', () => {
  it('prevents static→uploaded switches without media.read', () => {
    assert.equal(canSwitchMediaKind('static', false), false);
    assert.equal(canSwitchMediaKind('static', true), true);
    assert.equal(canSwitchMediaKind('media-asset', false), true);
    assert.equal(canSwitchMediaKind('media-asset', true), true);
  });
});
