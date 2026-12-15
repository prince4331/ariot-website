/**
 * Narrow ContentPage store access for the admin read service (CMS03-B1).
 *
 * The generated Prisma client predates the CMS02 models, so this adapter uses
 * parameterized `$queryRaw` on the shared Prisma client instead of regenerating
 * it. Only the exact columns needed for the read DTO are selected; revision
 * *content* is never queried. Query failures (including a missing CMS02 table)
 * become a typed ContentStoreUnavailableError — never fallback data.
 */

import { prisma } from '@/server/db';
import { ContentStoreUnavailableError } from './content-read-errors';
import type { ContentPageKey } from './content-page-keys';
import type {
  ContentPageRecord,
  ContentPageRepository,
  ContentRevisionRecord,
} from './content-read-types';

export function createPrismaContentPageRepository(): ContentPageRepository {
  return {
    async findPage(key: ContentPageKey): Promise<ContentPageRecord | null> {
      try {
        const rows = await prisma.$queryRaw<ContentPageRecord[]>`
          SELECT "key", "status", "schemaVersion", "draftContent", "publishedContent",
                 "publishedAt", "updatedAt"
          FROM "ContentPage"
          WHERE "key" = ${key}
          LIMIT 1
        `;
        return rows[0] ?? null;
      } catch {
        throw new ContentStoreUnavailableError();
      }
    },

    async listRevisionMetadata(key: ContentPageKey): Promise<ContentRevisionRecord[]> {
      try {
        return await prisma.$queryRaw<ContentRevisionRecord[]>`
          SELECT r."revision", r."publishedAt", r."publishedBy"
          FROM "ContentPageRevision" r
          JOIN "ContentPage" p ON p."id" = r."pageId"
          WHERE p."key" = ${key}
          ORDER BY r."revision" ASC
        `;
      } catch {
        throw new ContentStoreUnavailableError();
      }
    },
  };
}
