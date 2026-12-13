import { requireRole } from '@/server/auth/permissions';
import { exportSubscribers } from '@/server/admin/newsletter/read';
import { createSubscriberExportHandler } from '@/server/admin/newsletter/export-handler';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = createSubscriberExportHandler({
  authorize: async (headers) => {
    await requireRole('SUPER_ADMIN', headers);
  },
  read: exportSubscribers,
});
