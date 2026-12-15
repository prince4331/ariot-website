/**
 * Public CMS media resolver (CMS05).
 *
 * Verifies that every media reference in a published Robotics document is
 * either an approved bundled static image that exists on disk OR a public,
 * non-deleted raster IMAGE MediaAsset.
 */

import type { ContentMedia, RoboticsContent } from '@/lib/content/robotics-content-schema';
import { isApprovedImageMime, MEDIA_KIND } from '@/server/admin/media/media-policy';
import {
  APPROVED_STATIC_IMAGES,
  createStaticFileChecker,
  staticSrcToRelativePath,
  type StaticFileChecker,
} from '@/server/admin/content/content-static-assets';

export interface ResolvedMediaItem {
  src: string;
  alt: string;
}

export interface ResolvedRoboticsMedia {
  ogImage: ResolvedMediaItem;
  heroImage: ResolvedMediaItem;
  flagshipImage: ResolvedMediaItem;
}

export interface PublicMediaAssetRow {
  id: string;
  kind: string;
  mime: string;
  storageKey: string;
  cdnUrl: string | null;
  isPublic: boolean;
  deletedAt: Date | null;
}

export interface PublicMediaResolverDeps {
  findMediaAssets(ids: string[]): Promise<PublicMediaAssetRow[]>;
  checkStaticFile?: StaticFileChecker;
  getPublicUrl?: (storageKey: string, cdnUrl: string | null) => string;
}

function defaultPublicUrl(storageKey: string, cdnUrl: string | null): string {
  return cdnUrl ?? `/${storageKey}`;
}

function isEligibleAsset(row: PublicMediaAssetRow | undefined): row is PublicMediaAssetRow {
  return (
    row !== undefined &&
    row.kind === MEDIA_KIND.IMAGE &&
    row.isPublic &&
    row.deletedAt === null &&
    isApprovedImageMime(row.mime)
  );
}

export async function resolveRoboticsMedia(
  document: RoboticsContent,
  deps: PublicMediaResolverDeps,
): Promise<{ ok: true; media: ResolvedRoboticsMedia } | { ok: false }> {
  const checkFile = deps.checkStaticFile ?? createStaticFileChecker();
  const getUrl = deps.getPublicUrl ?? defaultPublicUrl;
  const slots = [document.seo.ogImage, document.hero.image, document.flagship.image];

  const assetIds = [
    ...new Set(
      slots
        .filter((m): m is Extract<ContentMedia, { kind: 'media-asset' }> => m.kind === 'media-asset')
        .map((m) => m.mediaId),
    ),
  ];

  const assetRows = assetIds.length > 0 ? await deps.findMediaAssets(assetIds) : [];

  const resolveOne = (media: ContentMedia): ResolvedMediaItem | null => {
    if (media.kind === 'static') {
      if (!APPROVED_STATIC_IMAGES.has(media.src)) return null;
      const rel = staticSrcToRelativePath(media.src);
      if (!rel || !checkFile(rel)) return null;
      return { src: media.src, alt: media.alt };
    }
    const row = assetRows.find((r) => r.id === media.mediaId);
    if (!isEligibleAsset(row)) return null;
    const url = getUrl(row.storageKey, row.cdnUrl);
    if (!url) return null;
    return { src: url, alt: media.alt };
  };

  const ogImage = resolveOne(document.seo.ogImage);
  const heroImage = resolveOne(document.hero.image);
  const flagshipImage = resolveOne(document.flagship.image);

  if (!ogImage || !heroImage || !flagshipImage) {
    return { ok: false };
  }

  return {
    ok: true,
    media: { ogImage, heroImage, flagshipImage },
  };
}
