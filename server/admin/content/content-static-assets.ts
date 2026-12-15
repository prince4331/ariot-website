/**
 * Approved bundled static assets for CMS content (CMS03-C1-R).
 *
 * Static `/media/...` references are validated against this explicit allowlist
 * and the real filesystem — NOT against a MediaAsset database row. SVG is
 * permitted only here, for vetted bundled files.
 */

import { lstatSync, realpathSync } from 'node:fs';
import { resolve, sep } from 'node:path';

/** Exact CMS01 src values approved for published static content. */
export const APPROVED_STATIC_IMAGES: ReadonlySet<string> = new Set([
  '/media/home/ariot-cleanbot-home.webp',
  '/media/products/autonomous-floor-cleaning-robot/products-autonomous-floor-cleaning-robot-hero-01-4x5.svg',
]);

const MEDIA_PREFIX = '/media/';

export type StaticFileChecker = (relativePath: string) => boolean;

function isContained(root: string, candidate: string): boolean {
  return candidate === root || candidate.startsWith(root + sep);
}

/** Filesystem-backed checker; never throws and never exposes paths to callers. */
export function createStaticFileChecker(
  root = resolve(process.cwd(), 'public', 'media'),
): StaticFileChecker {
  return (relativePath: string): boolean => {
    if (!relativePath || relativePath.startsWith('/') || relativePath.includes('\\')) return false;
    if (relativePath.includes('..') || relativePath.split('/').some((part) => !part)) return false;

    try {
      const realRoot = realpathSync(root);
      const candidate = resolve(realRoot, relativePath);
      if (!isContained(realRoot, candidate)) return false;

      const info = lstatSync(candidate);
      if (info.isSymbolicLink() || !info.isFile()) return false;

      const real = realpathSync(candidate);
      return isContained(realRoot, real) && real !== realRoot;
    } catch {
      return false;
    }
  };
}

/** Convert an approved CMS01 static src into a path relative to /media. */
export function staticSrcToRelativePath(src: string): string | null {
  if (!src.startsWith(MEDIA_PREFIX)) return null;
  return src.slice(MEDIA_PREFIX.length);
}
