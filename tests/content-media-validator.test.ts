/**
 * CMS03-C1-R focused media validation tests. The filesystem checker is either
 * injected or pointed at a temporary directory — no production DB is used.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createPublishMediaValidator,
  type MediaAssetRow,
  type PublishMediaTx,
} from '@/server/admin/content/content-media-validator';
import { createStaticFileChecker } from '@/server/admin/content/content-static-assets';
import { InvalidMediaReferenceError } from '@/server/admin/content/content-publish-errors';
import { validDocument, ALT } from './robotics-content-fixtures.ts';

const SVG =
  '/media/products/autonomous-floor-cleaning-robot/products-autonomous-floor-cleaning-robot-hero-01-4x5.svg';

function txWith(rows: MediaAssetRow[]): PublishMediaTx {
  return {
    mediaAsset: {
      findMany() {
        return Promise.resolve(rows);
      },
    },
  };
}

function uploadedRow(overrides: Partial<MediaAssetRow> = {}): MediaAssetRow {
  return {
    id: 'media_cleanbot_hero_01',
    kind: 'IMAGE',
    mime: 'image/webp',
    isPublic: true,
    deletedAt: null,
    ...overrides,
  };
}

function withHeroStatic(src: string) {
  const document = validDocument();
  document.hero.image = { kind: 'static', src, alt: ALT };
  return document;
}

/** All three image slots use approved static assets — no DB lookup required. */
function staticOnlyDocument() {
  const document = validDocument();
  document.seo.ogImage = {
    kind: 'static',
    src: '/media/home/ariot-cleanbot-home.webp',
    alt: ALT,
  };
  document.hero.image = {
    kind: 'static',
    src: '/media/home/ariot-cleanbot-home.webp',
    alt: ALT,
  };
  document.flagship.image = { kind: 'static', src: SVG, alt: ALT };
  return document;
}

describe('approved static assets', () => {
  it('accepts the CleanBot WebP with no MediaAsset row', async () => {
    const validate = createPublishMediaValidator(() => true);
    await validate(txWith([]), staticOnlyDocument());
  });

  it('accepts the CleanBot WebP from the real filesystem', async () => {
    const validate = createPublishMediaValidator(createStaticFileChecker());
    await validate(txWith([]), staticOnlyDocument());
  });

  it('accepts the approved bundled SVG without a MediaAsset row', async () => {
    const validate = createPublishMediaValidator(createStaticFileChecker());
    await validate(txWith([]), staticOnlyDocument());
  });

  it('rejects a missing static file', async () => {
    const validate = createPublishMediaValidator(() => false);
    await assert.rejects(validate(txWith([]), staticOnlyDocument()), InvalidMediaReferenceError);
  });

  it('rejects an unapproved static path even when the file would exist', async () => {
    const validate = createPublishMediaValidator(() => true);
    await assert.rejects(
      validate(txWith([]), withHeroStatic('/media/secret/evil.webp')),
      InvalidMediaReferenceError,
    );
  });

  it('rejects directories and traversal through the filesystem checker', () => {
    const check = createStaticFileChecker();
    assert.strictEqual(check('home'), false);
    assert.strictEqual(check('../secret.webp'), false);
    assert.strictEqual(check('/media/home/ariot-cleanbot-home.webp'), false);
    assert.strictEqual(check('home\\escape.webp'), false);
  });

  it('rejects a symlink escaping the media root', () => {
    const root = mkdtempSync(join(tmpdir(), 'ariot-media-check-'));
    try {
      const outside = join(root, '..', `${root.split('/').pop()}-outside.txt`);
      writeFileSync(outside, 'secret');
      symlinkSync(outside, join(root, 'escape.webp'));
      const check = createStaticFileChecker(root);
      assert.strictEqual(check('escape.webp'), false);
    } finally {
      rmSync(root, { recursive: true, force: true });
      const outside = join(root, '..', `${root.split('/').pop()}-outside.txt`);
      rmSync(outside, { force: true });
    }
  });
});

describe('uploaded media assets', () => {
  it('accepts a public non-deleted raster IMAGE', async () => {
    const validate = createPublishMediaValidator(() => true);
    await validate(txWith([uploadedRow()]), validDocument());
  });

  it('rejects a missing asset', async () => {
    const validate = createPublishMediaValidator(() => true);
    await assert.rejects(validate(txWith([]), validDocument()), InvalidMediaReferenceError);
  });

  it('rejects a private asset', async () => {
    const validate = createPublishMediaValidator(() => true);
    await assert.rejects(
      validate(txWith([uploadedRow({ isPublic: false })]), validDocument()),
      InvalidMediaReferenceError,
    );
  });

  it('rejects a deleted asset', async () => {
    const validate = createPublishMediaValidator(() => true);
    await assert.rejects(
      validate(txWith([uploadedRow({ deletedAt: new Date() })]), validDocument()),
      InvalidMediaReferenceError,
    );
  });

  it('rejects a wrong-kind asset', async () => {
    const validate = createPublishMediaValidator(() => true);
    await assert.rejects(
      validate(txWith([uploadedRow({ kind: 'VIDEO' })]), validDocument()),
      InvalidMediaReferenceError,
    );
  });

  it('rejects an uploaded SVG asset', async () => {
    const validate = createPublishMediaValidator(() => true);
    await assert.rejects(
      validate(txWith([uploadedRow({ mime: 'image/svg+xml' })]), validDocument()),
      InvalidMediaReferenceError,
    );
  });

  it('rejects an unapproved upload MIME type', async () => {
    const validate = createPublishMediaValidator(() => true);
    await assert.rejects(
      validate(txWith([uploadedRow({ mime: 'text/plain' })]), validDocument()),
      InvalidMediaReferenceError,
    );
  });
});
