/**
 * Client-safe CMS image-reference helpers (CMS04-B).
 *
 * Uploaded picks come from the existing media-search API, which requires
 * `media.read` server-side and returns only IMAGE assets. Its DTO carries
 * MIME type but NOT `isPublic`, so public status cannot be proven client
 * side: raster MIME eligibility is checked here, while the publish-time
 * server validator (public + raster + not deleted) stays authoritative.
 */

import { contentMediaSchema, type ContentMedia } from '@/lib/content/robotics-content-schema';
import { isApprovedStaticImageSrc } from './content-static-images';

/** Raster image MIME types the publish-time validator accepts for uploads. */
export const PUBLISH_ELIGIBLE_IMAGE_MIMES: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
];

export function isPublishEligibleImageMime(mime: string): boolean {
  return PUBLISH_ELIGIBLE_IMAGE_MIMES.includes(mime);
}

export function createStaticImageRef(src: string, alt: string): ContentMedia {
  return { kind: 'static', src, alt };
}

export function createMediaAssetRef(mediaId: string, alt: string): ContentMedia {
  return { kind: 'media-asset', mediaId, alt };
}

/** Local (CMS01 schema) validity of a single image reference. */
export function isValidMediaReference(ref: ContentMedia): boolean {
  return contentMediaSchema.safeParse(ref).success;
}

/**
 * Human-readable incompatibility reason for a picked uploaded asset, or
 * null when locally eligible. Public-status verification is deliberately
 * NOT claimed — see module docstring.
 */
export function uploadedAssetIssue(asset: { mimeType: string }): string | null {
  if (!isPublishEligibleImageMime(asset.mimeType)) {
    return 'Not eligible: CMS publication requires a public raster image (JPEG, PNG, WebP, or AVIF).';
  }
  return null;
}

/**
 * Switching a static reference to an uploaded one would create an empty
 * mediaId; without media.read that switch is prevented so the existing
 * bundled reference can never be accidentally lost.
 */
export function canSwitchMediaKind(
  fromKind: ContentMedia['kind'],
  canBrowseMedia: boolean,
): boolean {
  return canBrowseMedia || fromKind === 'media-asset';
}

export { isApprovedStaticImageSrc };
