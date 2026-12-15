/**
 * Publish-time media validation (CMS03-C1-R).
 *
 * Static references use an explicit allowlist plus injected filesystem
 * verification; uploaded references use the MediaAsset database. The two
 * strategies are independent — a static file needs no MediaAsset row, and a
 * MediaAsset row never proves that a static file exists.
 */

import type { RoboticsContent } from '@/lib/content/robotics-content-schema';
import { MEDIA_KIND, isApprovedImageMime } from '@/server/admin/media/media-policy';
import { InvalidMediaReferenceError } from './content-publish-errors';
import {
  APPROVED_STATIC_IMAGES,
  staticSrcToRelativePath,
  type StaticFileChecker,
} from './content-static-assets';

const MEDIA_SELECT = {
  id: true,
  kind: true,
  mime: true,
  isPublic: true,
  deletedAt: true,
} as const;

export interface MediaAssetRow {
  id: string;
  kind: string;
  mime: string;
  isPublic: boolean;
  deletedAt: Date | null;
}

export interface PublishMediaTx {
  mediaAsset: {
    findMany(args: {
      where: { id: { in: string[] } };
      select: typeof MEDIA_SELECT;
    }): PromiseLike<MediaAssetRow[]>;
  };
}

export type PublishMediaValidator = (
  tx: PublishMediaTx,
  document: RoboticsContent,
) => Promise<void>;

function collectReferences(document: RoboticsContent) {
  const ids = new Set<string>();
  const staticSrcs = new Set<string>();
  for (const media of [document.seo.ogImage, document.hero.image, document.flagship.image]) {
    if (media.kind === 'media-asset') {
      ids.add(media.mediaId);
    } else {
      staticSrcs.add(media.src);
    }
  }
  return { ids: [...ids], staticSrcs: [...staticSrcs] };
}

function isUsableUpload(row: MediaAssetRow | undefined): boolean {
  return (
    row !== undefined &&
    row.kind === MEDIA_KIND.IMAGE &&
    row.isPublic &&
    row.deletedAt === null &&
    isApprovedImageMime(row.mime)
  );
}

export function createPublishMediaValidator(checkFile: StaticFileChecker): PublishMediaValidator {
  return async function validatePublishMedia(tx, document): Promise<void> {
    const { ids, staticSrcs } = collectReferences(document);

    // Static assets: allowlist + real file, no DB lookup.
    for (const src of staticSrcs) {
      if (!APPROVED_STATIC_IMAGES.has(src)) throw new InvalidMediaReferenceError();
      const relativePath = staticSrcToRelativePath(src);
      if (relativePath === null || !checkFile(relativePath)) {
        throw new InvalidMediaReferenceError();
      }
    }

    // Uploaded assets: DB lookup only, with strict public raster IMAGE policy.
    if (ids.length === 0) return;
    const rows = await tx.mediaAsset.findMany({
      where: { id: { in: ids } },
      select: MEDIA_SELECT,
    });
    for (const id of ids) {
      if (!isUsableUpload(rows.find((row) => row.id === id))) {
        throw new InvalidMediaReferenceError();
      }
    }
  };
}
