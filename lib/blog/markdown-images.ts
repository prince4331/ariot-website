/**
 * Pure Markdown image helpers for the Blog Editor — BLOG-MEDIA-01.
 *
 * Framework-agnostic utilities for:
 *   - Client-side blog image file validation (JPEG, PNG, WebP, AVIF <= 10 MB)
 *   - Safe media URL checking (blocks data:, javascript:, vbscript:)
 *   - Cursor-preserving Markdown image + optional caption insertion
 *   - Parsing, updating, and removing inserted Markdown image blocks
 */

export const BLOG_APPROVED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

export const BLOG_MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export interface ParsedMarkdownImage {
  /** Zero-based occurrence index in the document. */
  index: number;
  altText: string;
  url: string;
  caption: string;
  startOffset: number;
  endOffset: number;
}

export function validateBlogImageFile(file: {
  type: string;
  size: number;
}): { ok: true } | { ok: false; message: string } {
  if (!BLOG_APPROVED_IMAGE_MIMES.has(file.type)) {
    return {
      ok: false,
      message: 'Unsupported file type. Use JPEG, PNG, WebP, or AVIF.',
    };
  }
  if (file.size > BLOG_MAX_IMAGE_BYTES) {
    return {
      ok: false,
      message: 'Image exceeds the 10 MB limit.',
    };
  }
  return { ok: true };
}

export function isSafeMediaUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function deriveAltFromFilename(filename: string): string {
  const base = filename.replace(/\.[^/.]+$/, '');
  return base.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function sanitizeInlineText(raw: string): string {
  return raw.replace(/[\r\n]+/g, ' ').trim();
}

export function formatMarkdownImageBlock(input: {
  url: string;
  altText: string;
  caption?: string | null;
}): string {
  const cleanUrl = input.url.trim();
  const cleanAlt = sanitizeInlineText(input.altText).replace(/[\[\]]/g, '');
  const cleanCaption = input.caption ? sanitizeInlineText(input.caption).replace(/\*/g, '') : '';

  const imageLine = `![${cleanAlt}](${cleanUrl})`;
  if (!cleanCaption) {
    return imageLine;
  }
  return `${imageLine}\n\n*${cleanCaption}*`;
}

export function insertMarkdownImageAtCursor(
  body: string,
  selectionStart: number,
  selectionEnd: number,
  block: string,
): { nextBody: string; nextCursor: number } {
  const clampedStart = Math.max(0, Math.min(selectionStart, body.length));
  const clampedEnd = Math.max(clampedStart, Math.min(selectionEnd, body.length));

  const before = body.slice(0, clampedStart);
  const after = body.slice(clampedEnd);

  let prefix = '';
  if (before.length > 0) {
    if (before.endsWith('\n\n')) prefix = '';
    else if (before.endsWith('\n')) prefix = '\n';
    else prefix = '\n\n';
  }

  let suffix = '';
  if (after.length > 0) {
    if (after.startsWith('\n\n')) suffix = '';
    else if (after.startsWith('\n')) suffix = '\n';
    else suffix = '\n\n';
  }

  const inserted = `${prefix}${block}${suffix}`;
  const nextBody = `${before}${inserted}${after}`;
  const nextCursor = before.length + prefix.length + block.length;

  return { nextBody, nextCursor };
}

/**
 * Matches a Markdown image `![alt](url)` optionally followed by a blank line
 * and a single-line italic caption `*caption*` (not `**bold**`).
 */
const MARKDOWN_IMAGE_BLOCK_RE = /!\[([^\]\r\n]*)\]\(([^)\s\r\n]+)\)(?:\r?\n\r?\n\*([^*\r\n]+)\*)?/g;

export function parseMarkdownImages(body: string): ParsedMarkdownImage[] {
  const results: ParsedMarkdownImage[] = [];
  let index = 0;

  for (const match of body.matchAll(MARKDOWN_IMAGE_BLOCK_RE)) {
    const full = match[0];
    const startOffset = match.index ?? 0;
    results.push({
      index: index++,
      altText: match[1] ?? '',
      url: match[2] ?? '',
      caption: match[3] ?? '',
      startOffset,
      endOffset: startOffset + full.length,
    });
  }

  return results;
}

export function updateMarkdownImageAt(
  body: string,
  target: ParsedMarkdownImage,
  next: { url: string; altText: string; caption?: string | null },
): string {
  const replacement = formatMarkdownImageBlock(next);
  return `${body.slice(0, target.startOffset)}${replacement}${body.slice(target.endOffset)}`;
}

export function removeMarkdownImageAt(body: string, target: ParsedMarkdownImage): string {
  const before = body.slice(0, target.startOffset);
  const after = body.slice(target.endOffset);
  const combined = `${before}${after}`.replace(/\n{3,}/g, '\n\n');
  return combined.replace(/^\n+/, '').replace(/\n+$/, '');
}
