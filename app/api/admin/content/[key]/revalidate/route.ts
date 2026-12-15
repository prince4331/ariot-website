/**
 * POST /api/admin/content/[key]/revalidate — explicit public cache recovery.
 *
 * Thin production wiring only: requires `content.publish`, validates same-origin
 * mutation and supported page key, and invalidates the public content cache
 * without touching or retrying any database publication transaction.
 */

import { PERMISSIONS } from '@/server/auth/permission-catalog';
import { requirePermission } from '@/server/auth/permissions';
import { createRevalidateContentApi } from '@/server/admin/content/content-lifecycle-handlers';
import { invalidatePublicContent } from '@/server/public/revalidate-content';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const handlePost = createRevalidateContentApi({
  authorize: async () => {
    await requirePermission(PERMISSIONS.content.publish);
  },
  revalidate: invalidatePublicContent,
});

export async function POST(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return handlePost(key, request);
}
