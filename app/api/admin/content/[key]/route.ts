/**
 * GET /api/admin/content/[key] — CMS03-D1 read endpoint.
 *
 * Thin production wiring only: authorization (`content.read`), key allowlist,
 * validation, and DTO shaping all live in `getContentPage`. No raw Prisma query
 * and no public-cache revalidation happens here.
 */

import { createGetContentApi } from '@/server/admin/content/content-api-handlers';
import { getContentPage } from '@/server/admin/content/content-page-reader';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const handleGet = createGetContentApi(getContentPage);

export async function GET(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return handleGet(key, request);
}
