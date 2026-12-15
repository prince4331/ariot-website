/**
 * PUT /api/admin/content/[key]/draft — CMS03-D1 draft-save endpoint.
 *
 * Thin production wiring only: authorization (`content.write`), strict request
 * validation, optimistic concurrency, transactional persistence, and audit all
 * live in `saveContentDraft`. No publication fields, no public-cache
 * revalidation, and no direct Prisma access in this handler.
 */

import { PERMISSIONS } from '@/server/auth/permission-catalog';
import { requirePermission } from '@/server/auth/permissions';
import { createSaveContentDraftApi } from '@/server/admin/content/content-api-handlers';
import { saveContentDraft } from '@/server/admin/content/content-draft-saver';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const handlePut = createSaveContentDraftApi({
  // Server-side session/RBAC only; no client identity or permission is read.
  authorize: async () => {
    await requirePermission(PERMISSIONS.content.write);
  },
  save: saveContentDraft,
});

export async function PUT(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return handlePut(key, request);
}
