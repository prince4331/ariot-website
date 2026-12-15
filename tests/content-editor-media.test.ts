/** CMS04-B media-reference tests: static allowlist, eligibility, schema. */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  createMediaAssetRef,
  createStaticImageRef,
  isPublishEligibleImageMime,
  isValidMediaReference,
  uploadedAssetIssue,
} from '@/components/admin/content/content-media-reference';
import { APPROVED_STATIC_IMAGE_SRCS } from '@/components/admin/content/content-static-images';

const GOOD_ALT = 'ARIOT CleanBot robot cleaning a warehouse floor';

describe('static image allowlist parity', () => {
  it('client list exactly mirrors the authoritative server allowlist', () => {
    const serverSource = readFileSync(
      resolve(process.cwd(), 'server/admin/content/content-static-assets.ts'),
      'utf8',
    );
    const serverSrcs = [...serverSource.matchAll(/'(\/media\/[^']+)'/g)].map((m) => m[1]);
    assert.deepEqual([...APPROVED_STATIC_IMAGE_SRCS].sort(), [...new Set(serverSrcs)].sort());
    assert.ok(APPROVED_STATIC_IMAGE_SRCS.length >= 1);
  });
});

describe('uploaded asset eligibility', () => {
  it('accepts only publish-eligible raster MIME types', () => {
    for (const mime of ['image/jpeg', 'image/png', 'image/webp', 'image/avif']) {
      assert.equal(isPublishEligibleImageMime(mime), true, mime);
      assert.equal(uploadedAssetIssue({ mimeType: mime }), null, mime);
    }
    for (const mime of ['image/svg+xml', 'image/gif', 'video/mp4', 'application/pdf']) {
      assert.equal(isPublishEligibleImageMime(mime), false, mime);
      const issue = uploadedAssetIssue({ mimeType: mime });
      assert.ok(issue !== null && issue.includes('raster'), mime);
    }
  });
});

describe('image reference construction and local validation', () => {
  it('valid static references pass; arbitrary URLs and traversal fail', () => {
    const approved = APPROVED_STATIC_IMAGE_SRCS[0] as string;
    assert.equal(isValidMediaReference(createStaticImageRef(approved, GOOD_ALT)), true);
    assert.equal(
      isValidMediaReference(createStaticImageRef('https://evil.example.com/x.png', GOOD_ALT)),
      false,
    );
    assert.equal(
      isValidMediaReference(createStaticImageRef('/media/../secret.png', GOOD_ALT)),
      false,
    );
    assert.equal(isValidMediaReference(createStaticImageRef('/etc/passwd.png', GOOD_ALT)), false);
    assert.equal(
      isValidMediaReference(createStaticImageRef('media/relative.png', GOOD_ALT)),
      false,
    );
  });

  it('valid media-asset references pass; malformed ids and weak alt fail', () => {
    assert.equal(isValidMediaReference(createMediaAssetRef('media_cleanbot_01', GOOD_ALT)), true);
    assert.equal(
      isValidMediaReference(createMediaAssetRef('bad/id/with/slashes', GOOD_ALT)),
      false,
    );
    assert.equal(isValidMediaReference(createMediaAssetRef('', GOOD_ALT)), false);
    assert.equal(isValidMediaReference(createMediaAssetRef('media_cleanbot_01', 'image')), false);
    assert.equal(isValidMediaReference(createMediaAssetRef('media_cleanbot_01', 'short')), false);
  });

  it('caption is optional and schema-bounded', () => {
    const withCaption = {
      ...createMediaAssetRef('media_cleanbot_01', GOOD_ALT),
      caption: 'Prototype unit seven on site',
    };
    assert.equal(isValidMediaReference(withCaption), true);
    const longCaption = { ...withCaption, caption: 'x'.repeat(201) };
    assert.equal(isValidMediaReference(longCaption), false);
  });
});
