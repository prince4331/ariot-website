/**
 * Dedicated public server-side reader for the Robotics CMS page (CMS05).
 *
 * Strictly separated from admin DTOs/mutations:
 *   - Never reads or exposes `draftContent`, `revisions`, `auditLog`, `actor`,
 *     or concurrency tokens.
 *   - Enforces the 7-state publication & fallback policy.
 *   - Wraps production reads in `taggedCache` with `PUBLIC_CONTENT_TAG` +
 *     `publicContentPageTag('robotics')`; transient DB errors rethrow so they
 *     are never cached as valid content.
 */

import {
  ROBOTICS_CONTENT_SCHEMA_VERSION,
  roboticsContentSchema,
  type RoboticsContent,
} from '@/lib/content/robotics-content-schema';
import { getCanonicalRoboticsInitialContent } from '@/lib/content/robotics-initial-content';
import { postgresCode } from '@/server/admin/content/content-persistence';
import {
  resolveRoboticsMedia,
  type PublicMediaAssetRow,
  type ResolvedRoboticsMedia,
} from './content-media-resolver';
import { PUBLIC_CONTENT_TAG, publicContentPageTag, taggedCache } from './tagged-cache';

export interface PublicContentPageRow {
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  schemaVersion: number;
  publishedContent: unknown;
  publishedAt: Date | null;
}

export interface PublicRoboticsReaderDeps {
  findPublishedPage(key: string): Promise<PublicContentPageRow | null>;
  findMediaAssets(ids: string[]): Promise<PublicMediaAssetRow[]>;
  checkStaticFile?: (relativePath: string) => boolean;
  getPublicUrl?: (storageKey: string, cdnUrl: string | null) => string;
}

export type PublicRoboticsContentResolution =
  | {
      kind: 'published';
      document: RoboticsContent;
      resolvedMedia: ResolvedRoboticsMedia;
      publishedAt: string | null;
    }
  | {
      kind: 'fallback_static';
      reason: 'not_initialized' | 'table_unavailable';
      document: RoboticsContent;
      resolvedMedia: ResolvedRoboticsMedia;
    }
  | {
      kind: 'unavailable';
      reason: 'unpublished' | 'archived';
    }
  | {
      kind: 'invalid';
      reason: 'invalid_document' | 'invalid_media';
    };

function staticFallbackMedia(doc: RoboticsContent): ResolvedRoboticsMedia {
  const toStatic = (m: RoboticsContent['hero']['image']) =>
    m.kind === 'static' ? { src: m.src, alt: m.alt } : { src: '', alt: m.alt };
  return {
    ogImage: toStatic(doc.seo.ogImage),
    heroImage: toStatic(doc.hero.image),
    flagshipImage: toStatic(doc.flagship.image),
  };
}

async function resolveInternal(
  deps: PublicRoboticsReaderDeps,
): Promise<PublicRoboticsContentResolution> {
  let row: PublicContentPageRow | null;
  try {
    row = await deps.findPublishedPage('robotics');
  } catch (error) {
    if (postgresCode(error) === '42P01') {
      const doc = getCanonicalRoboticsInitialContent();
      return {
        kind: 'fallback_static',
        reason: 'table_unavailable',
        document: doc,
        resolvedMedia: staticFallbackMedia(doc),
      };
    }
    throw error;
  }

  if (!row) {
    const doc = getCanonicalRoboticsInitialContent();
    return {
      kind: 'fallback_static',
      reason: 'not_initialized',
      document: doc,
      resolvedMedia: staticFallbackMedia(doc),
    };
  }

  if (row.status === 'DRAFT') {
    return { kind: 'unavailable', reason: 'unpublished' };
  }
  if (row.status === 'ARCHIVED') {
    return { kind: 'unavailable', reason: 'archived' };
  }

  if (row.schemaVersion !== ROBOTICS_CONTENT_SCHEMA_VERSION) {
    return { kind: 'invalid', reason: 'invalid_document' };
  }

  const parsed = roboticsContentSchema.safeParse(row.publishedContent);
  if (!parsed.success) {
    return { kind: 'invalid', reason: 'invalid_document' };
  }

  const mediaResult = await resolveRoboticsMedia(parsed.data, {
    findMediaAssets: deps.findMediaAssets,
    checkStaticFile: deps.checkStaticFile,
    getPublicUrl: deps.getPublicUrl,
  });

  if (!mediaResult.ok) {
    return { kind: 'invalid', reason: 'invalid_media' };
  }

  return {
    kind: 'published',
    document: parsed.data,
    resolvedMedia: mediaResult.media,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
  };
}

async function createProductionDeps(): Promise<PublicRoboticsReaderDeps> {
  const [{ prisma }, { getMediaStorageProvider }] = await Promise.all([
    import('@/server/db'),
    import('@/server/storage/get-media-storage-provider'),
  ]);
  const storage = getMediaStorageProvider();
  return {
    findPublishedPage: async (key) => {
      const rows = await prisma.$queryRaw<PublicContentPageRow[]>`
        SELECT "status", "schemaVersion", "publishedContent", "publishedAt"
        FROM "ContentPage"
        WHERE "key" = ${key}
        LIMIT 1
      `;
      return rows[0] ?? null;
    },
    findMediaAssets: (ids) =>
      prisma.mediaAsset.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          kind: true,
          mime: true,
          storageKey: true,
          cdnUrl: true,
          isPublic: true,
          deletedAt: true,
        },
      }),
    getPublicUrl: (storageKey, cdnUrl) => storage.getPublicUrl(storageKey, cdnUrl),
  };
}

export async function resolvePublicRoboticsContent(
  deps?: PublicRoboticsReaderDeps,
): Promise<PublicRoboticsContentResolution> {
  if (deps) {
    return resolveInternal(deps);
  }
  return taggedCache(
    ['content', 'public', 'robotics'],
    [PUBLIC_CONTENT_TAG, publicContentPageTag('robotics')],
    async () => {
      const prodDeps = await createProductionDeps();
      return resolveInternal(prodDeps);
    },
  );
}
