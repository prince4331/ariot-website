/** tests/robotics-content-schema.test.ts — CMS01 / CMS01-S. Document structure tests; no DB or React. */

import { it } from 'node:test';
import { strict as assert } from 'node:assert';
import { roboticsContentSchema } from '../lib/content/robotics-content-schema.ts';
import { assertInvalid, validDocument } from './robotics-content-fixtures.ts';

it('accepts a complete version 1 document with both media kinds', () => {
  const result = roboticsContentSchema.safeParse(validDocument());
  assert.equal(result.success, true);
  if (result.success) {
    assert.strictEqual(result.data.schemaVersion, 1);
    assert.strictEqual(result.data.hero.image.kind, 'static');
    assert.strictEqual(result.data.flagship.image.kind, 'media-asset');
  }
});

it('accepts every declared feature status', () => {
  for (const status of ['IMPLEMENTED', 'IN_DEVELOPMENT', 'PLANNED', 'NOT_VERIFIED'] as const) {
    const document = validDocument();
    const technology = { ...document.technologies[0], status };
    assert.equal(
      roboticsContentSchema.safeParse({ ...document, technologies: [technology] }).success,
      true,
      `Expected "${status}" to be accepted.`,
    );
  }
});

it('rejects unknown top-level and nested fields', () => {
  const document = validDocument();
  assert.equal(roboticsContentSchema.safeParse({ ...document, surprise: true }).success, false);
  const hero = { ...document.hero, html: '<b>bold</b>' };
  assert.equal(roboticsContentSchema.safeParse({ ...document, hero }).success, false);
});

it('rejects missing sections, missing required fields, and wrong versions', () => {
  const document = validDocument();
  assertInvalid(roboticsContentSchema.safeParse({ ...document, pilot: undefined }), 'pilot');
  const hero = { ...document.hero };
  delete (hero as { heading?: string }).heading;
  assertInvalid(roboticsContentSchema.safeParse({ ...document, hero }), 'hero.heading');
  assertInvalid(
    roboticsContentSchema.safeParse({ ...document, schemaVersion: 2 }),
    'schemaVersion',
  );
  assertInvalid(
    roboticsContentSchema.safeParse({ ...document, schemaVersion: undefined }),
    'schemaVersion',
  );
});

it('rejects unsupported and missing feature statuses', () => {
  const document = validDocument();
  const unsupported = { ...document.technologies[0], status: 'DONE' };
  assertInvalid(
    roboticsContentSchema.safeParse({ ...document, technologies: [unsupported] }),
    'technologies.0.status',
  );
  const missing = { ...document.technologies[0] };
  delete (missing as { status?: string }).status;
  assertInvalid(
    roboticsContentSchema.safeParse({ ...document, technologies: [missing] }),
    'technologies.0.status',
  );
});

it('rejects duplicate technology keys and unsupported icons', () => {
  const document = validDocument();
  const duplicate = { ...document.technologies[1], key: document.technologies[0].key };
  assertInvalid(
    roboticsContentSchema.safeParse({
      ...document,
      technologies: [document.technologies[0], duplicate],
    }),
    'technologies.1.key',
  );
  const badIcon = { ...document.technologies[0], iconKey: 'skull' };
  assertInvalid(
    roboticsContentSchema.safeParse({ ...document, technologies: [badIcon] }),
    'technologies.0.iconKey',
  );
});
