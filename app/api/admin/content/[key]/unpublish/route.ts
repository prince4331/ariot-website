/**
 * POST /api/admin/content/[key]/unpublish — CMS03-D2 unpublish endpoint.
 *
 * Thin production wiring only: `content.publish` preflight, strict request
 * validation, and the approved `unpublishContentPage` service, which
 * preserves the draft and revision history (no hard deletion, no Prisma).
 * Public-cache invalidation is intentionally absent until the public CMS
 * renderer is connected; it must then run post-commit only.
 */

import { PERMISSIONS } from '@/server/auth/permission-catalog';
import { requirePermission } from '@/server/auth/permissions';
import { createUnpublishContentApi } from '@/server/admin/content/content-lifecycle-handlers';
import { unpublishContentPage } from '@/server/admin/content/content-unpublisher';
import { invalidatePublicContent } from '@/server/public/revalidate-content';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const handlePost = createUnpublishContentApi({
  authorize: async () => {
    await requirePermission(PERMISSIONS.content.publish);
  },
  unpublish: unpublishContentPage,
  onCommitted: invalidatePublicContent,
});

export async function POST(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return handlePost(key, request);
}
