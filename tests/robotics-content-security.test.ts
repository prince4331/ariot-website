/** tests/robotics-content-security.test.ts — CMS01-R / CMS01-S. URL, media, and text security tests. */

import { it } from 'node:test';
import { strict as assert } from 'node:assert';
import { ctaHrefSchema, roboticsContentSchema } from '../lib/content/robotics-content-schema.ts';
import { HERO_SRC, assertInvalid, parseWith, validDocument } from './robotics-content-fixtures.ts';

it('accepts internal CTA paths and rejects unsafe schemes', () => {
  for (const href of [
    '/quote',
    '/research#labs',
    '#cleanbot',
    '/blog?page=2',
    '/blog?q=robot%20nav',
  ]) {
    assert.equal(ctaHrefSchema.safeParse(href).success, true, `Expected "${href}" to pass.`);
  }
  for (const href of [
    'https://evil.example',
    '//evil.example',
    'javascript:alert(1)',
    'mailto:hello@ariot.dev',
    'data:text/html;base64,PHNjcmlwdD4=',
    '/quote with space',
    '\\evil.example',
  ]) {
    assert.equal(ctaHrefSchema.safeParse(href).success, false, `Expected "${href}" to fail.`);
  }
  assertInvalid(
    parseWith({
      hero: {
        ...validDocument().hero,
        ctas: [{ label: 'Click', href: 'javascript:alert(1)' }],
      },
    }),
    'hero.ctas.0.href',
  );
});

it('rejects CTA traversal, encoded separators, control bytes, empty anchors, and bad escapes', () => {
  for (const href of [
    '/a/..//evil.example',
    '/%2e%2e//evil.example',
    '/.%2e//evil.example',
    '/%2f%2fevil.example',
    '/%5cevil.example',
    '/a\\evil.example',
    '/%0aevil',
    '/%00evil',
    '#',
    '/quote#',
    '/%',
    '/%zz',
    '/%E0%A4%A',
  ]) {
    assert.equal(ctaHrefSchema.safeParse(href).success, false, `Expected "${href}" to fail.`);
  }
  assertInvalid(
    parseWith({
      hero: {
        ...validDocument().hero,
        ctas: [{ label: 'Click', href: '/a/..//evil.example' }],
      },
    }),
    'hero.ctas.0.href',
  );
});

it('rejects malformed media references and requires meaningful alt text', () => {
  const document = validDocument();
  for (const src of ['/etc/passwd', '/media/../secret.webp']) {
    assertInvalid(
      roboticsContentSchema.safeParse({
        ...document,
        hero: {
          ...document.hero,
          image: { kind: 'static', src, alt: 'Descriptive alt text' },
        },
      }),
      'hero.image.src',
    );
  }
  const brokenAsset = { kind: 'media-asset', mediaId: '../asset', alt: 'Broken reference' };
  assertInvalid(
    roboticsContentSchema.safeParse({
      ...document,
      flagship: { ...document.flagship, image: brokenAsset },
    }),
    'flagship.image.mediaId',
  );
  const remote = { kind: 'remote', src: '/x.webp', alt: 'Remote image' };
  assert.equal(
    roboticsContentSchema.safeParse({ ...document, hero: { ...document.hero, image: remote } })
      .success,
    false,
  );
  for (const image of [
    { kind: 'static', src: HERO_SRC },
    { kind: 'static', src: HERO_SRC, alt: 'image' },
  ]) {
    assertInvalid(
      roboticsContentSchema.safeParse({ ...document, hero: { ...document.hero, image } }),
      'hero.image.alt',
    );
  }
});

it('rejects raw HTML while accepting ordinary punctuation', () => {
  const heading = '<script>alert(1)</script>';
  assertInvalid(parseWith({ hero: { ...validDocument().hero, heading } }), 'hero.heading');
  const safeHeading = 'R&D — Meet CleanBot.';
  assert.equal(
    parseWith({ hero: { ...validDocument().hero, heading: safeHeading } }).success,
    true,
  );
});

it('applies plain-text rules to alt text, rejecting null bytes and other control characters', () => {
  const document = validDocument();
  for (const alt of [
    'ARIOT CleanBot\u0000concept render',
    'ARIOT CleanBot\u0001concept render',
    'ARIOT CleanBot\u001fconcept render',
    'ARIOT CleanBot\u007fconcept render',
    'ARIOT CleanBot <b>concept</b> render',
  ]) {
    assertInvalid(
      roboticsContentSchema.safeParse({
        ...document,
        hero: {
          ...document.hero,
          image: { kind: 'static', src: HERO_SRC, alt },
        },
      }),
      'hero.image.alt',
    );
  }
  assertInvalid(
    roboticsContentSchema.safeParse({
      ...document,
      flagship: {
        ...document.flagship,
        image: {
          kind: 'media-asset',
          mediaId: 'media_cleanbot_hero_01',
          alt: 'ARIOT CleanBot\u0000concept render',
        },
      },
    }),
    'flagship.image.alt',
  );
});
