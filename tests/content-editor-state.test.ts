/** CMS04-B pure editor-state tests: immutability, preservation, round-trip. */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  cloneDocument,
  createEmptyCta,
  createEmptyFutureDirection,
  createEmptyMilestone,
  createEmptyProblemItem,
  createEmptyRoadmapItem,
  createEmptySpec,
  createEmptyTechnology,
  documentsEqual,
  insertAt,
  isDocumentDirty,
  moveItem,
  removeAt,
  replaceAt,
  serializeEditorDocument,
  withSection,
  withoutKey,
} from '@/components/admin/content/content-editor-state';
import { validDocument } from './robotics-content-fixtures.ts';

describe('initialization and immutability', () => {
  it('clone is fully independent of the incoming DTO document', () => {
    const doc = validDocument();
    const clone = cloneDocument(doc);
    clone.hero.heading = 'Changed heading entirely';
    (clone.technologies[0] as { name: string }).name = 'Mutated';
    assert.notEqual(doc.hero.heading, 'Changed heading entirely');
    assert.notEqual(doc.technologies[0]?.name, 'Mutated');
  });

  it('withSection returns a new document and preserves other sections by reference', () => {
    const doc = validDocument();
    const next = withSection(doc, 'seo', { ...doc.seo, title: 'A brand new SEO title' });
    assert.notStrictEqual(next, doc);
    assert.equal(next.seo.title, 'A brand new SEO title');
    assert.strictEqual(next.hero, doc.hero);
    assert.strictEqual(next.technologies, doc.technologies);
    assert.notEqual(doc.seo.title, 'A brand new SEO title');
  });

  it('updating one array item preserves sibling fields exactly', () => {
    const doc = validDocument();
    const techs = replaceAt(doc.technologies, 1, {
      ...(doc.technologies[1] as NonNullable<(typeof doc.technologies)[number]>),
      name: 'Renamed Technology',
    });
    assert.equal(techs[1]?.name, 'Renamed Technology');
    assert.deepEqual(techs[0], doc.technologies[0]);
    assert.notEqual(doc.technologies[1]?.name, 'Renamed Technology');
  });

  it('preserves schemaVersion through updates', () => {
    const doc = validDocument();
    const next = withSection(doc, 'milestones', doc.milestones);
    assert.equal(next.schemaVersion, 1);
    assert.equal(next.schemaVersion, doc.schemaVersion);
  });
});

describe('array operations are immutable', () => {
  it('insertAt / removeAt / moveItem never mutate the input array', () => {
    const original = ['a', 'b', 'c'];
    assert.deepEqual(insertAt(original, 1, 'x'), ['a', 'x', 'b', 'c']);
    assert.deepEqual(removeAt(original, 0), ['b', 'c']);
    assert.deepEqual(moveItem(original, 2, 0), ['c', 'a', 'b']);
    assert.deepEqual(moveItem(original, 0, 2), ['b', 'c', 'a']);
    assert.deepEqual(moveItem(original, 1, 1), ['a', 'b', 'c']);
    assert.deepEqual(original, ['a', 'b', 'c']);
  });
});

describe('dirty detection and optional fields', () => {
  it('equal clones are clean; any field change is dirty', () => {
    const doc = validDocument();
    assert.equal(isDocumentDirty(doc, cloneDocument(doc)), false);
    const changed = withSection(doc, 'hero', { ...doc.hero, heading: 'Different heading here' });
    assert.equal(isDocumentDirty(doc, changed), true);
  });

  it('undefined-valued optional keys equal missing keys', () => {
    const doc = validDocument();
    const withUndefined = { hero: { ...doc.hero, headingHighlight: undefined } };
    const without = { hero: withoutKey(doc.hero, 'headingHighlight') };
    assert.equal(documentsEqual(withUndefined.hero, without.hero), true);
    assert.equal('headingHighlight' in without.hero, false);
  });

  it('withoutKey returns a copy without mutating the input', () => {
    const doc = validDocument();
    const tech = doc.technologies[0] as NonNullable<(typeof doc.technologies)[number]>;
    const stripped = withoutKey(tech, 'chips');
    assert.equal('chips' in stripped, false);
    assert.ok('chips' in tech);
  });
});

describe('serialization round-trip', () => {
  it('serializeEditorDocument loses no supported field of a valid document', () => {
    const doc = validDocument();
    const serialized = serializeEditorDocument(doc);
    assert.deepEqual(serialized, doc);
    assert.deepEqual(Object.keys(serialized).sort(), Object.keys(doc).sort());
  });

  it('serialized output drops undefined optionals and carries no UI row ids', () => {
    const doc = validDocument();
    const withUndefined = {
      ...doc,
      hero: { ...doc.hero, headingHighlight: undefined, statusLine: undefined },
    };
    const serialized = serializeEditorDocument(withUndefined) as unknown as Record<
      string,
      Record<string, unknown>
    >;
    assert.equal('headingHighlight' in serialized.hero, false);
    assert.equal('statusLine' in serialized.hero, false);
    assert.ok(!JSON.stringify(serialized).includes('rowId'));
    assert.ok(!JSON.stringify(serialized).includes('row-'));
  });
});

describe('empty-item factories match schema shapes', () => {
  it('technology factory has exactly the schema fields with a safe status', () => {
    assert.deepEqual(Object.keys(createEmptyTechnology()).sort(), [
      'description',
      'iconKey',
      'key',
      'name',
      'status',
    ]);
    assert.equal(createEmptyTechnology().status, 'NOT_VERIFIED');
  });

  it('other factories produce schema-shaped blank items', () => {
    assert.deepEqual(createEmptyCta(), { label: '', href: '' });
    assert.deepEqual(createEmptyProblemItem(), { title: '', description: '' });
    assert.equal(createEmptySpec().status, 'NOT_VERIFIED');
    assert.equal(createEmptyMilestone().status, 'NOT_VERIFIED');
    assert.deepEqual(Object.keys(createEmptyRoadmapItem()).sort(), [
      'description',
      'label',
      'title',
    ]);
    assert.deepEqual(Object.keys(createEmptyFutureDirection()).sort(), [
      'description',
      'iconKey',
      'title',
    ]);
  });
});
