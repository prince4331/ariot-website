/**
 * POST /api/admin/content/[key]/publish — CMS03-D2 publish endpoint.
 *
 * Thin production wiring only: `content.publish` preflight, strict request
 * validation, and the approved `publishContentPage` service (which publishes
 * the stored server-side draft only). No client content, no direct Prisma.
 * Public-cache invalidation is intentionally absent until the public CMS
 * renderer is connected; it must then run post-commit only.
 */

import { PERMISSIONS } from '@/server/auth/permission-catalog';
import { requirePermission } from '@/server/auth/permissions';
import { createPublishContentApi } from '@/server/admin/content/content-lifecycle-handlers';
import { publishContentPage } from '@/server/admin/content/content-publisher';
import { invalidatePublicContent } from '@/server/public/revalidate-content';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const handlePost = createPublishContentApi({
  authorize: async () => {
    await requirePermission(PERMISSIONS.content.publish);
  },
  publish: publishContentPage,
  onCommitted: invalidatePublicContent,
});

export async function POST(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return handlePost(key, request);
}
