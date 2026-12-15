/**
 * CMS05 regression tests (1-10): Public Robotics content resolution & security boundaries.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { getCanonicalRoboticsInitialContent } from '@/lib/content/robotics-initial-content';
import {
  resolvePublicRoboticsContent,
  type PublicContentPageRow,
  type PublicRoboticsReaderDeps,
} from '@/server/public/robotics-content';
import type { PublicMediaAssetRow } from '@/server/public/content-media-resolver';

function makeDeps(overrides: Partial<PublicRoboticsReaderDeps> = {}): PublicRoboticsReaderDeps {
  return {
    findPublishedPage: async () => ({
      status: 'PUBLISHED',
      schemaVersion: 1,
      publishedContent: getCanonicalRoboticsInitialContent(),
      publishedAt: new Date('2026-01-15T00:00:00.000Z'),
    }),
    findMediaAssets: async () => [],
    checkStaticFile: () => true,
    getPublicUrl: (key, cdn) => cdn ?? `/${key}`,
    ...overrides,
  };
}

describe('CMS05: public Robotics content resolution (1-10)', () => {
  it('1. resolves a valid published document', async () => {
    const doc = getCanonicalRoboticsInitialContent();
    doc.hero.heading = 'Published Robotics Heading';
    const res = await resolvePublicRoboticsContent(
      makeDeps({
        findPublishedPage: async () => ({
          status: 'PUBLISHED',
          schemaVersion: 1,
          publishedContent: doc,
          publishedAt: new Date('2026-01-15T00:00:00.000Z'),
        }),
      }),
    );
    assert.equal(res.kind, 'published');
    if (res.kind === 'published') {
      assert.equal(res.document.hero.heading, 'Published Robotics Heading');
      assert.equal(res.publishedAt, '2026-01-15T00:00:00.000Z');
    }
  });

  it('2. published document with a newer draft renders only the published snapshot', async () => {
    const published = getCanonicalRoboticsInitialContent();
    published.hero.heading = 'Published Snapshot';
    const rowWithDraft = {
      status: 'PUBLISHED' as const,
      schemaVersion: 1,
      publishedContent: published,
      publishedAt: new Date('2026-01-15T00:00:00.000Z'),
      draftContent: { ...published, hero: { ...published.hero, heading: 'Newer Unsaved Draft' } },
      updatedAt: new Date('2026-02-01T00:00:00.000Z'),
    };
    const res = await resolvePublicRoboticsContent(
      makeDeps({
        findPublishedPage: async () => rowWithDraft as unknown as PublicContentPageRow,
      }),
    );
    assert.equal(res.kind, 'published');
    if (res.kind === 'published') {
      assert.equal(res.document.hero.heading, 'Published Snapshot');
      assert.equal('draftContent' in res, false);
    }
  });

  it('3. missing page record before initialization falls back to canonical static content', async () => {
    const res = await resolvePublicRoboticsContent(
      makeDeps({ findPublishedPage: async () => null }),
    );
    assert.equal(res.kind, 'fallback_static');
    if (res.kind === 'fallback_static') {
      assert.equal(res.reason, 'not_initialized');
      assert.equal(res.document.hero.heading, 'Meet ARIOT CleanBot.');
    }
  });

  it('4. expected unmigrated content-table condition (42P01 / P2021) falls back cleanly', async () => {
    const res = await resolvePublicRoboticsContent(
      makeDeps({
        findPublishedPage: async () => {
          const err = new Error('table missing') as Error & { code?: string };
          err.code = 'P2021';
          throw err;
        },
      }),
    );
    assert.equal(res.kind, 'fallback_static');
    if (res.kind === 'fallback_static') {
      assert.equal(res.reason, 'table_unavailable');
    }
  });

  it('5. intentionally unpublished (DRAFT) page is unavailable without static fallback', async () => {
    const res = await resolvePublicRoboticsContent(
      makeDeps({
        findPublishedPage: async () => ({
          status: 'DRAFT',
          schemaVersion: 1,
          publishedContent: getCanonicalRoboticsInitialContent(),
          publishedAt: null,
        }),
      }),
    );
    assert.deepEqual(res, { kind: 'unavailable', reason: 'unpublished' });
  });

  it('6. archived page is unavailable without static fallback', async () => {
    const res = await resolvePublicRoboticsContent(
      makeDeps({
        findPublishedPage: async () => ({
          status: 'ARCHIVED',
          schemaVersion: 1,
          publishedContent: getCanonicalRoboticsInitialContent(),
          publishedAt: null,
        }),
      }),
    );
    assert.deepEqual(res, { kind: 'unavailable', reason: 'archived' });
  });

  it('7. invalid or corrupted published document fails safely as invalid', async () => {
    const res = await resolvePublicRoboticsContent(
      makeDeps({
        findPublishedPage: async () => ({
          status: 'PUBLISHED',
          schemaVersion: 1,
          publishedContent: { bad: 'corrupt' },
          publishedAt: new Date(),
        }),
      }),
    );
    assert.deepEqual(res, { kind: 'invalid', reason: 'invalid_document' });
  });

  it('8. unexpected database failure is rethrown and not misclassified as absent', async () => {
    await assert.rejects(
      () =>
        resolvePublicRoboticsContent(
          makeDeps({
            findPublishedPage: async () => {
              throw new Error('ECONNREFUSED');
            },
          }),
        ),
      /ECONNREFUSED/,
    );
  });

  it('9. rejects invalid, deleted, or private media references in published content', async () => {
    const doc = getCanonicalRoboticsInitialContent();
    doc.hero.image = { kind: 'media-asset', mediaId: 'asset_private', alt: 'Private image' };

    const checkAsset = (row: PublicMediaAssetRow[]) =>
      resolvePublicRoboticsContent(
        makeDeps({
          findPublishedPage: async () => ({
            status: 'PUBLISHED',
            schemaVersion: 1,
            publishedContent: doc,
            publishedAt: new Date(),
          }),
          findMediaAssets: async () => row,
        }),
      );

    // Private asset
    const priv = await checkAsset([
      {
        id: 'asset_private',
        kind: 'IMAGE',
        mime: 'image/webp',
        storageKey: 'uploads/a.webp',
        cdnUrl: null,
        isPublic: false,
        deletedAt: null,
      },
    ]);
    assert.deepEqual(priv, { kind: 'invalid', reason: 'invalid_media' });

    // Deleted asset
    const deleted = await checkAsset([
      {
        id: 'asset_private',
        kind: 'IMAGE',
        mime: 'image/webp',
        storageKey: 'uploads/a.webp',
        cdnUrl: null,
        isPublic: true,
        deletedAt: new Date(),
      },
    ]);
    assert.deepEqual(deleted, { kind: 'invalid', reason: 'invalid_media' });

    // Valid public asset
    const valid = await checkAsset([
      {
        id: 'asset_private',
        kind: 'IMAGE',
        mime: 'image/webp',
        storageKey: 'uploads/a.webp',
        cdnUrl: null,
        isPublic: true,
        deletedAt: null,
      },
    ]);
    assert.equal(valid.kind, 'published');
    if (valid.kind === 'published') {
      assert.equal(valid.resolvedMedia.heroImage.src, '/uploads/a.webp');
    }
  });

  it('10. public resolution DTO discloses no administrative fields', async () => {
    const res = await resolvePublicRoboticsContent(makeDeps());
    assert.equal(res.kind, 'published');
    const keys = Object.keys(res);
    assert.deepEqual(keys.sort(), ['document', 'kind', 'publishedAt', 'resolvedMedia']);
    assert.equal('updatedAt' in res, false);
    assert.equal('revisions' in res, false);
    assert.equal('draft' in res, false);
  });
});
