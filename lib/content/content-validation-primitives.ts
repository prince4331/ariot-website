/**
 * Reusable Zod validation primitives for ARIOT content documents.
 *
 * Framework-agnostic building blocks shared by the robotics content schema
 * and its editor/renderer boundaries. Plain text, internal CTA URLs, stable
 * keys, and media references all validate here. No product copy, specs, or
 * claims live in this module.
 */

import { z } from 'zod';

const RAW_HTML_PATTERN = /<[a-z!/][^>]*>/i;
const CONTROL_CHARS_PATTERN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
/** All C0 controls plus DEL, including LF/CR/tab, for decoded URL inspection. */
const URL_CONTROL_CHARS_PATTERN = /[\u0000-\u001f\u007f]/;
const MALFORMED_PERCENT_PATTERN = /%(?![0-9A-Fa-f]{2})/;

/** Fixed origin used only to normalize and verify internal destinations. */
const TRUSTED_ORIGIN = 'https://ariot.invalid';

function decodePercentEscapes(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/** Plain-text rules shared by every textual field, including image alt text. */
function checkPlainText(value: string, addIssue: (message: string) => void): void {
  if (RAW_HTML_PATTERN.test(value)) {
    addIssue('Raw HTML is not allowed.');
  }
  if (CONTROL_CHARS_PATTERN.test(value)) {
    addIssue('Control characters are not allowed.');
  }
}

/** Trimmed, length-bounded plain text; rejects markup and control chars. */
export const contentText = (max: number, min = 1) =>
  z
    .string()
    .trim()
    .min(min, `Must be at least ${min} character${min === 1 ? '' : 's'}.`)
    .max(max, `Must be ${max} characters or fewer.`)
    .superRefine((value, ctx) => {
      checkPlainText(value, (message) => ctx.addIssue({ code: 'custom', message }));
    });

/** Stable URL-safe identity used by the editor and renderer. */
export const stableKeySchema = z
  .string()
  .trim()
  .min(3, 'Key must be at least 3 characters.')
  .max(48, 'Key must be 48 characters or fewer.')
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Key must be lowercase letters, digits, and single hyphens.',
  );

/**
 * Internal destinations only: "/quote", "/research#labs", "#cleanbot".
 *
 * Rejects external and protocol-relative URLs, literal and percent-encoded
 * dot-segment traversal, backslashes, control characters, malformed percent
 * escapes, empty anchors, and paths that normalize to a leading double slash.
 * Normalization is verified against a fixed, trusted origin; no external URLs
 * are supported.
 */
export const ctaHrefSchema = z
  .string()
  .trim()
  .min(1, 'Link is required.')
  .max(200, 'Link must be 200 characters or fewer.')
  .regex(
    /^(?:\/(?!\/)|#)[A-Za-z0-9\-._~!$&'()*+,;=:@/?#%]*$/,
    'Use an internal path ("/quote") or an in-page anchor ("#cleanbot").',
  )
  .superRefine((value, ctx) => {
    if (MALFORMED_PERCENT_PATTERN.test(value)) {
      ctx.addIssue({ code: 'custom', message: 'Malformed percent encoding.' });
      return;
    }

    const decoded = decodePercentEscapes(value);
    if (decoded === null) {
      ctx.addIssue({ code: 'custom', message: 'Malformed percent encoding.' });
      return;
    }

    if (URL_CONTROL_CHARS_PATTERN.test(value) || URL_CONTROL_CHARS_PATTERN.test(decoded)) {
      ctx.addIssue({ code: 'custom', message: 'Control characters are not allowed.' });
    }
    if (value.includes('\\') || decoded.includes('\\')) {
      ctx.addIssue({ code: 'custom', message: 'Backslashes are not allowed.' });
    }

    // Inspect the path alone so an encoded "?" or "#" cannot hide traversal.
    const [rawPath = ''] = value.split(/[?#]/, 1);
    const decodedPath = decodePercentEscapes(rawPath) ?? rawPath;
    if (
      decodedPath.split('/').some((segment) => segment === '.' || segment === '..') ||
      decodedPath.startsWith('//')
    ) {
      ctx.addIssue({ code: 'custom', message: 'Path traversal is not allowed.' });
    }

    let url: URL;
    try {
      url = new URL(value, TRUSTED_ORIGIN);
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Invalid link.' });
      return;
    }
    if (url.origin !== TRUSTED_ORIGIN) {
      ctx.addIssue({ code: 'custom', message: 'External links are not allowed.' });
    }
    if (url.pathname.startsWith('//')) {
      ctx.addIssue({ code: 'custom', message: 'Use an unambiguous internal path.' });
    }
    if (value.includes('#') && url.hash.length === 0) {
      ctx.addIssue({ code: 'custom', message: 'An anchor name is required.' });
    }
  });

const ALT_BLOCKLIST = new Set([
  'image',
  'photo',
  'picture',
  'alt text',
  'image description',
  'screenshot',
]);

export const altTextSchema = z
  .string()
  .trim()
  .min(10, 'Alt text must describe the image (at least 10 characters).')
  .max(300, 'Alt text must be 300 characters or fewer.')
  .superRefine((value, ctx) => {
    checkPlainText(value, (message) => ctx.addIssue({ code: 'custom', message }));
    if (ALT_BLOCKLIST.has(value.toLowerCase())) {
      ctx.addIssue({ code: 'custom', message: 'Alt text must be descriptive.' });
    }
  });

export const staticMediaSrcSchema = z
  .string()
  .trim()
  .max(300)
  .regex(
    /^\/media\/[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*\.(?:avif|jpe?g|png|svg|webp)$/,
    'Static images must be a supported file under /media/.',
  )
  .refine((value) => !value.includes('..'), 'Path traversal is not allowed.');

export const mediaAssetIdSchema = z
  .string()
  .trim()
  .min(3, 'Media reference is required.')
  .max(64, 'Media reference is too long.')
  .regex(/^[A-Za-z0-9_-]+$/, 'Media reference contains unsupported characters.');

/**
 * Image reference. Static paths and uploaded MediaAsset rows are a
 * discriminated union so the renderer resolves each through the right pipeline.
 */
export const contentMediaSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('static'),
    src: staticMediaSrcSchema,
    alt: altTextSchema,
    caption: contentText(200).optional(),
  }),
  z.strictObject({
    kind: z.literal('media-asset'),
    mediaId: mediaAssetIdSchema,
    alt: altTextSchema,
    caption: contentText(200).optional(),
  }),
]);

export type ContentMedia = z.infer<typeof contentMediaSchema>;
