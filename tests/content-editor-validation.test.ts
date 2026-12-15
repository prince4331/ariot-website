/** CMS04-B validation mapping tests (authoritative CMS01 schema reuse). */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  fieldErrors,
  validateEditorDocument,
} from '@/components/admin/content/content-editor-state';
import type { RoboticsContent } from '@/lib/content/robotics-content-schema';
import { validDocument } from './robotics-content-fixtures.ts';

function issuesAt(doc: RoboticsContent, pathKey: string): string[] {
  const result = validateEditorDocument(doc);
  return result.byPath.get(pathKey) ?? [];
}

describe('validateEditorDocument', () => {
  it('accepts the complete valid saved draft', () => {
    const result = validateEditorDocument(validDocument());
    assert.equal(result.valid, true);
    assert.equal(result.issues.length, 0);
    assert.equal(result.sectionsWithIssues.size, 0);
  });

  it('rejects unsafe external CTA URLs and maps them to hero', () => {
    const doc = validDocument();
    doc.hero.ctas[0] = { label: 'Visit', href: 'https://evil.example.com/phish' };
    const result = validateEditorDocument(doc);
    assert.equal(result.valid, false);
    assert.ok(result.sectionsWithIssues.has('hero'));
    assert.ok(issuesAt(doc, 'hero.ctas.0.href').length > 0);
    assert.deepEqual(
      fieldErrors(result, ['hero', 'ctas', 0, 'href']),
      issuesAt(doc, 'hero.ctas.0.href'),
    );
  });

  it('rejects protocol-relative and traversal CTA hrefs', () => {
    for (const href of ['//evil.example.com', '/media/../secret', 'javascript:alert(1)']) {
      const doc = validDocument();
      doc.pilot.cta = { label: 'Pilot', href };
      assert.ok(issuesAt(doc, 'pilot.cta.href').length > 0, href);
    }
  });

  it('detects duplicate technology keys in the technologies section', () => {
    const doc = validDocument();
    const first = doc.technologies[0] as NonNullable<(typeof doc.technologies)[number]>;
    const second = doc.technologies[1] as NonNullable<(typeof doc.technologies)[number]>;
    doc.technologies = [first, { ...second, key: first.key }];
    const result = validateEditorDocument(doc);
    assert.equal(result.valid, false);
    assert.ok(result.sectionsWithIssues.has('technologies'));
    const messages = issuesAt(doc, 'technologies.1.key');
    assert.ok(messages.some((m) => m.includes('Duplicate')));
  });

  it('rejects non-canonical status and icon values', () => {
    const badStatus = validDocument();
    const tech = badStatus.technologies[0] as unknown as Record<string, unknown>;
    tech.status = 'DONE';
    assert.ok(issuesAt(badStatus, 'technologies.0.status').length > 0);

    const badIcon = validDocument();
    (badIcon.technologies[0] as unknown as Record<string, unknown>).iconKey = 'rocket';
    assert.ok(issuesAt(badIcon, 'technologies.0.iconKey').length > 0);
  });

  it('requires descriptive alt text on every image reference', () => {
    for (const alt of ['image', 'photo', 'short']) {
      const doc = validDocument();
      (doc.seo.ogImage as { alt: string }).alt = alt;
      assert.ok(issuesAt(doc, 'seo.ogImage.alt').length > 0, alt);
    }
  });

  it('enforces schema string and array bounds', () => {
    const longTitle = validDocument();
    longTitle.seo.title = 'x'.repeat(71);
    assert.ok(issuesAt(longTitle, 'seo.title').length > 0);

    const noTech = validDocument();
    noTech.technologies = [];
    assert.ok(issuesAt(noTech, 'technologies').length > 0);

    const manyChips = validDocument();
    const tech = {
      ...(manyChips.technologies[0] as NonNullable<(typeof manyChips.technologies)[number]>),
      chips: ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
    };
    manyChips.technologies = [
      tech,
      ...(manyChips.technologies[1] ? [manyChips.technologies[1]] : []),
    ];
    assert.ok(issuesAt(manyChips, 'technologies.0.chips').length > 0);
  });

  it('keeps optional-field semantics: omitted optionals stay valid', () => {
    const doc = validDocument();
    delete (doc.hero as { headingHighlight?: string }).headingHighlight;
    delete (doc.hero as { statusLine?: string }).statusLine;
    delete (doc.pilot as { eyebrow?: string }).eyebrow;
    const tech = doc.technologies[0] as unknown as Record<string, unknown>;
    delete tech.chips;
    delete tech.eyebrow;
    const result = validateEditorDocument(doc);
    assert.equal(result.valid, true, JSON.stringify(result.issues));
  });

  it('allows empty technicalSpecs and futureDirections (schema minimum 0)', () => {
    const doc = validDocument();
    doc.technicalSpecs = [];
    doc.futureDirections = [];
    assert.equal(validateEditorDocument(doc).valid, true);
  });

  it('maps issues to the correct sections and leaves clean sections alone', () => {
    const doc = validDocument();
    doc.flagship.badge.tone = 'neon' as never;
    doc.roadmap = [];
    const result = validateEditorDocument(doc);
    assert.ok(result.sectionsWithIssues.has('flagship'));
    assert.ok(result.sectionsWithIssues.has('roadmap'));
    assert.ok(!result.sectionsWithIssues.has('seo'));
    assert.ok(issuesAt(doc, 'flagship.badge.tone').length > 0);
  });
});
