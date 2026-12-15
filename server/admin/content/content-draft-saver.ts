/**
 * Production wiring for the admin draft-save service (CMS03-B2-R).
 *
 * Tests import `createContentDraftSaver` directly and never load this module,
 * so no Prisma client is initialized in unit tests.
 */

import { PERMISSIONS } from '@/server/auth/permission-catalog';
import { requirePermission } from '@/server/auth/permissions';
import { prisma } from '@/server/db';
import {
  createPrismaContentDraftRepository,
  type ContentDraftStore,
} from './content-draft-repository';
import { createContentDraftSaver } from './save-content-draft';

// The shared client satisfies the narrow injected store contract at runtime;
// the cast only hides generated-client typing details, not any behavior.
const contentDraftStore = prisma as unknown as ContentDraftStore;

/** Requires `content.write`; never grants publishing capability. */
export const saveContentDraft = createContentDraftSaver({
  authorize: async () => {
    const context = await requirePermission(PERMISSIONS.content.write);
    return { userId: context.userId, roles: context.roles };
  },
  repository: createPrismaContentDraftRepository(contentDraftStore),
});
