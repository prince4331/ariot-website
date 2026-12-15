/**
 * Production wiring for the admin content read service (CMS03-B1).
 *
 * Tests import `createContentPageReader` from `get-content-page.ts` directly so
 * they never load this module (and therefore never initialize a DB client).
 */

import { PERMISSIONS } from '@/server/auth/permission-catalog';
import { requirePermission } from '@/server/auth/permissions';
import { createPrismaContentPageRepository } from './content-page-repository';
import { createContentPageReader } from './get-content-page';

/** Requires `content.read`; denies every caller without it before any DB query. */
export const getContentPage = createContentPageReader({
  authorize: async () => {
    await requirePermission(PERMISSIONS.content.read);
  },
  repository: createPrismaContentPageRepository(),
});
