import { requireRole } from '@/server/auth/permissions';
import { prisma } from '@/server/db';
import {
  EXPORT_LIMIT,
  PAGE_SIZE,
  subscriberSelect,
  subscriberWhere,
  type SubscriberQuery,
} from './query';

const orderBy = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];

export async function listSubscribers(query: SubscriberQuery) {
  await requireRole('SUPER_ADMIN');
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const where = subscriberWhere(query);
  return prisma.$transaction(
    async (tx) => {
      const [total, monthly, matching] = await Promise.all([
        tx.newsletter.count(),
        tx.newsletter.count({ where: { createdAt: { gte: monthStart } } }),
        tx.newsletter.count({ where }),
      ]);
      const pages = Math.max(1, Math.ceil(matching / PAGE_SIZE));
      const page = Math.min(query.page, pages);
      const items = await tx.newsletter.findMany({
        where,
        select: subscriberSelect,
        orderBy,
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      });
      return { total, monthly, matching, page, pages, items };
    },
    { isolationLevel: 'RepeatableRead' },
  );
}

export async function exportSubscribers(query: SubscriberQuery, headers: Headers) {
  await requireRole('SUPER_ADMIN', headers);
  const rows = await prisma.newsletter.findMany({
    where: subscriberWhere(query),
    select: subscriberSelect,
    orderBy,
    take: EXPORT_LIMIT + 1,
  });
  return rows.length > EXPORT_LIMIT ? null : rows;
}
