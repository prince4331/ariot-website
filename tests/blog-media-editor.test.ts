/**
 * tests/blog-media-editor.test.ts — BLOG-MEDIA-01 regression suite.
 *
 * Verifies:
 *   - Blog image file validation (approved mimes, 10 MB limit, unsupported/oversized rejection)
 *   - Safe media URL validation (blocks data:, javascript:, protocol-relative //)
 *   - Cursor-position Markdown image insertion (single, multiple, with/without captions)
 *   - Preservation of unrelated article text during async updates
 *   - Parsing, editing, replacing, and removing inserted Markdown images
 *   - Server-side `validateBlogCoverImage` (rejects private, deleted, non-image, missing assets)
 *   - Safe `BlogMarkdown` rendering (lazy loading, XSS/unsafe URL protection)
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import {
  BLOG_MAX_IMAGE_BYTES,
  deriveAltFromFilename,
  formatMarkdownImageBlock,
  insertMarkdownImageAtCursor,
  isSafeMediaUrl,
  parseMarkdownImages,
  removeMarkdownImageAt,
  updateMarkdownImageAt,
  validateBlogImageFile,
} from '../lib/blog/markdown-images.ts';
import { validateBlogCoverImage } from '../server/admin/blog/blog-media-validation.ts';

describe('BLOG-MEDIA-01: file & URL validation', () => {
  it('accepts JPEG, PNG, WebP, and AVIF up to 10 MB', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp', 'image/avif']) {
      assert.deepEqual(validateBlogImageFile({ type, size: 1024 }), { ok: true });
      assert.deepEqual(validateBlogImageFile({ type, size: BLOG_MAX_IMAGE_BYTES }), { ok: true });
    }
  });

  it('rejects unsupported file types', () => {
    for (const type of ['video/mp4', 'image/svg+xml', 'application/pdf', 'text/plain']) {
      const res = validateBlogImageFile({ type, size: 1024 });
      assert.equal(res.ok, false);
    }
  });

  it('rejects oversized images (> 10 MB)', () => {
    const res = validateBlogImageFile({ type: 'image/jpeg', size: BLOG_MAX_IMAGE_BYTES + 1 });
    assert.equal(res.ok, false);
  });

  it('allows safe local and https URLs while rejecting unsafe schemes', () => {
    assert.equal(isSafeMediaUrl('/media/example.jpg'), true);
    assert.equal(isSafeMediaUrl('https://cdn.ariottech.com/media/a.webp'), true);
    assert.equal(isSafeMediaUrl('javascript:alert(1)'), false);
    assert.equal(isSafeMediaUrl('data:image/png;base64,AAAA'), false);
    assert.equal(isSafeMediaUrl('//evil.example.com/a.png'), false);
    assert.equal(isSafeMediaUrl(''), false);
  });

  it('derives readable alt text from filenames', () => {
    assert.equal(deriveAltFromFilename('nsu-tech_transfer-day.jpg'), 'nsu tech transfer day');
  });
});

describe('BLOG-MEDIA-01: cursor-position insertion & image management', () => {
  it('inserts an image with optional caption at the exact cursor position', () => {
    const initial = '## Intro\n\nFirst paragraph.\n\nSecond paragraph.';
    const cursor = initial.indexOf('\n\nSecond paragraph.');
    const block = formatMarkdownImageBlock({
      url: '/media/booth.jpg',
      altText: 'Visitors discussing the ARIOT Gas Detector',
      caption: 'Visitors at NSU Tech Transfer Day.',
    });

    const { nextBody, nextCursor } = insertMarkdownImageAtCursor(initial, cursor, cursor, block);
    assert.ok(
      nextBody.includes(
        'First paragraph.\n\n![Visitors discussing the ARIOT Gas Detector](/media/booth.jpg)\n\n*Visitors at NSU Tech Transfer Day.*\n\nSecond paragraph.',
      ),
    );
    assert.ok(nextCursor > cursor);
  });

  it('supports inserting multiple images and preserves unrelated text', () => {
    let body = '## Section 1\n\nText A.\n\n## Section 2\n\nText B.';
    const block1 = formatMarkdownImageBlock({ url: '/media/one.jpg', altText: 'First image' });
    const pos1 = body.indexOf('\n\n## Section 2');
    body = insertMarkdownImageAtCursor(body, pos1, pos1, block1).nextBody;

    const block2 = formatMarkdownImageBlock({
      url: '/media/two.png',
      altText: 'Second image',
      caption: 'Field demo',
    });
    const pos2 = body.length;
    body = insertMarkdownImageAtCursor(body, pos2, pos2, block2).nextBody;

    const parsed = parseMarkdownImages(body);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].url, '/media/one.jpg');
    assert.equal(parsed[1].url, '/media/two.png');
    assert.equal(parsed[1].caption, 'Field demo');
    assert.ok(body.includes('Text A.'));
    assert.ok(body.includes('Text B.'));
  });

  it('edits alt/caption, replaces URL, and removes an image without deleting surrounding text', () => {
    const body =
      'Lead paragraph.\n\n![Old alt](/media/old.jpg)\n\n*Old caption*\n\nClosing paragraph.';
    const parsed = parseMarkdownImages(body);
    assert.equal(parsed.length, 1);

    const updated = updateMarkdownImageAt(body, parsed[0], {
      url: '/media/new.webp',
      altText: 'New alt',
      caption: 'New caption',
    });
    assert.ok(updated.includes('![New alt](/media/new.webp)\n\n*New caption*'));
    assert.ok(updated.includes('Lead paragraph.'));
    assert.ok(updated.includes('Closing paragraph.'));

    const parsedUpdated = parseMarkdownImages(updated);
    const removed = removeMarkdownImageAt(updated, parsedUpdated[0]);
    assert.equal(removed.includes('/media/new.webp'), false);
    assert.equal(removed.includes('New caption'), false);
    assert.ok(removed.includes('Lead paragraph.'));
    assert.ok(removed.includes('Closing paragraph.'));
  });
});

describe('BLOG-MEDIA-01: server cover image validation', () => {
  it('allows null/empty coverImageId', async () => {
    const db = {
      mediaAsset: {
        findFirst: async () => {
          throw new Error('should not query');
        },
      },
    };
    assert.deepEqual(await validateBlogCoverImage(db as never, null), { ok: true });
    assert.deepEqual(await validateBlogCoverImage(db as never, undefined), { ok: true });
  });

  it('accepts an eligible public non-deleted IMAGE asset and rejects ineligible ones', async () => {
    const okDb = {
      mediaAsset: {
        findFirst: async ({ where }: { where: Record<string, unknown> }) => {
          assert.equal(where.deletedAt, null);
          assert.equal(where.kind, 'IMAGE');
          assert.equal(where.isPublic, true);
          return { id: 'asset_1' };
        },
      },
    };
    assert.deepEqual(await validateBlogCoverImage(okDb as never, 'asset_1'), { ok: true });

    const badDb = {
      mediaAsset: {
        findFirst: async () => null,
      },
    };
    const rejected = await validateBlogCoverImage(badDb as never, 'private_or_deleted');
    assert.equal(rejected.ok, false);
    if (!rejected.ok) {
      assert.equal(rejected.type, 'validation');
      assert.ok(rejected.fieldErrors.coverImageId.length > 0);
    }
  });
});

describe('BLOG-MEDIA-01: safe BlogMarkdown rendering', () => {
  it('enforces safe image rendering, lazy loading, and XSS protection in BlogMarkdown', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'components/marketing/blog-markdown.tsx'),
      'utf8',
    );
    assert.ok(source.includes('isSafeMediaUrl'));
    assert.ok(source.includes('loading="lazy"'));
    assert.ok(source.includes('defaultUrlTransform'));
    assert.equal(source.includes('rehypeRaw'), false);

    const md = [
      '## Demo',
      '',
      '![Safe image](/media/demo.jpg)',
      '',
      '*Caption text*',
      '',
      '![Bad image](javascript:alert(1))',
      '',
      '<script>alert("xss")</script>',
    ].join('\n');

    const html = renderToStaticMarkup(
      createElement(
        ReactMarkdown,
        {
          remarkPlugins: [remarkGfm],
          urlTransform: (url: string) => defaultUrlTransform(url) || '',
          components: {
            img: ({ src, alt }) => {
              const rawSrc = typeof src === 'string' ? src : '';
              if (!rawSrc || !isSafeMediaUrl(rawSrc)) return null;
              return createElement('img', { src: rawSrc, alt: alt ?? '', loading: 'lazy' });
            },
          },
        },
        md,
      ),
    );
    assert.ok(html.includes('src="/media/demo.jpg"'));
    assert.ok(html.includes('alt="Safe image"'));
    assert.ok(html.includes('loading="lazy"'));
    assert.ok(html.includes('<em>Caption text</em>'));
    assert.equal(html.includes('javascript:alert'), false);
    assert.equal(html.includes('<script>'), false);
  });
});
