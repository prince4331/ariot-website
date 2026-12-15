/**
 * Production wiring for the CMS04-A admin content loader.
 *
 * Tests import the pure factory from `admin-content-loader.ts` so this
 * module (which wires the session/RBAC + Prisma-backed read service) is
 * never loaded in unit tests. Page-level UI imports only `loadAdminContentPage`
 * and the resulting DTO — never repositories or Prisma directly.
 */

import { PERMISSIONS } from '@/server/auth/permission-catalog';
import { requirePermission } from '@/server/auth/permissions';
import { createAdminContentPageLoader } from './admin-content-loader';
import { getContentPage } from './content-page-reader';

export const loadAdminContentPage = createAdminContentPageLoader({
  authorize: async () => {
    const context = await requirePermission(PERMISSIONS.content.read);
    return context.permissions;
  },
  read: getContentPage,
});
