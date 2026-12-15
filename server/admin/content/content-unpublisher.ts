/** Production wiring for CMS03-C2 unpublishing. */

import { PERMISSIONS } from '@/server/auth/permission-catalog';
import { requirePermission } from '@/server/auth/permissions';
import { prisma } from '@/server/db';
import type { PublishStore } from './content-publish-types';
import { createContentUnpublishRepository } from './content-state-repository';
import { createContentUnpublisher } from './unpublish-content-page';

const store = prisma as unknown as PublishStore;

export const unpublishContentPage = createContentUnpublisher({
  authorize: async () => {
    const context = await requirePermission(PERMISSIONS.content.publish);
    return { userId: context.userId, roles: context.roles };
  },
  repository: createContentUnpublishRepository(store),
});
