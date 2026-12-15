/**
 * Production wiring for CMS03-C1 publishing. Tests import the pure factory
 * directly and never load this module, so no DB client is created in tests.
 */

import { PERMISSIONS } from '@/server/auth/permission-catalog';
import { requirePermission } from '@/server/auth/permissions';
import { prisma } from '@/server/db';
import { createPublishMediaValidator } from './content-media-validator';
import { createPrismaContentPublishRepository } from './content-publish-repository';
import type { PublishStore } from './content-publish-types';
import { createStaticFileChecker } from './content-static-assets';
import { createContentPublisher } from './publish-content-page';

const publishStore = prisma as unknown as PublishStore;
const validatePublishMedia = createPublishMediaValidator(createStaticFileChecker());

/** Requires `content.publish`; CONTENT_ADMIN is denied by the default policy. */
export const publishContentPage = createContentPublisher({
  authorize: async () => {
    const context = await requirePermission(PERMISSIONS.content.publish);
    return { userId: context.userId, roles: context.roles };
  },
  repository: createPrismaContentPublishRepository(publishStore, validatePublishMedia),
});
