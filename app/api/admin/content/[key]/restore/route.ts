/**
 * POST /api/admin/content/[key]/restore — CMS03-D2 revision restoration.
 *
 * Thin production wiring only: BOTH `content.write` and `content.publish`
 * are required before body consumption, then the approved
 * `restoreContentRevision` service restores the historical snapshot into
 * the draft only — it never publishes automatically. No client document,
 * no direct Prisma access. Public-cache invalidation is intentionally
 * absent until the public CMS renderer is connected (post-commit only).
 */

import { PERMISSIONS } from '@/server/auth/permission-catalog';
import { requirePermission } from '@/server/auth/permissions';
import { createRestoreContentApi } from '@/server/admin/content/content-lifecycle-handlers';
import { restoreContentRevision } from '@/server/admin/content/content-revision-restorer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const handlePost = createRestoreContentApi({
  // Array form enforces ALL permissions: write + publish.
  authorize: async () => {
    await requirePermission([PERMISSIONS.content.write, PERMISSIONS.content.publish]);
  },
  restore: restoreContentRevision,
});

export async function POST(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return handlePost(key, request);
}
