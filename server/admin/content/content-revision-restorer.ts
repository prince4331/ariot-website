/** Production wiring for CMS03-C2 revision restoration. */

import { PERMISSIONS } from '@/server/auth/permission-catalog';
import { requirePermission } from '@/server/auth/permissions';
import { prisma } from '@/server/db';
import type { PublishStore } from './content-publish-types';
import { createContentRevisionRestoreRepository } from './content-state-repository';
import { createContentRevisionRestorer } from './restore-content-revision';

const store = prisma as unknown as PublishStore;

/** requirePermission with an array enforces ALL permissions (write + publish). */
export const restoreContentRevision = createContentRevisionRestorer({
  authorize: async () => {
    const context = await requirePermission([
      PERMISSIONS.content.write,
      PERMISSIONS.content.publish,
    ]);
    return { userId: context.userId, roles: context.roles };
  },
  repository: createContentRevisionRestoreRepository(store),
});
