import type { Prisma } from '@/lib/generated/prisma/client';
import { z } from 'zod';

export const subscriberQuerySchema = z.object({
  q: z.string().trim().max(254).default(''),
  status: z.enum(['ALL', 'PENDING', 'CONFIRMED', 'UNSUBSCRIBED']).default('ALL'),
  source: z.enum(['ALL', 'footer', 'blog', 'other']).default('ALL'),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});
export type SubscriberQuery = z.infer<typeof subscriberQuerySchema>;
export const PAGE_SIZE = 25;
export const EXPORT_LIMIT = 10000;
export const subscriberSelect = {
  id: true,
  email: true,
  source: true,
  status: true,
  createdAt: true,
} as const;
export type SubscriberRow = Prisma.NewsletterGetPayload<{ select: typeof subscriberSelect }>;

export function subscriberWhere(query: SubscriberQuery): Prisma.NewsletterWhereInput {
  const conditions: Prisma.NewsletterWhereInput[] = [];
  if (query.q) {
    const literal = query.q.replace(/[\\%_]/g, '\\$&');
    conditions.push({ email: { contains: literal, mode: 'insensitive' } });
  }
  if (query.status !== 'ALL') conditions.push({ status: query.status });
  if (query.source === 'other')
    conditions.push({ OR: [{ source: null }, { source: { notIn: ['footer', 'blog'] } }] });
  else if (query.source !== 'ALL') conditions.push({ source: query.source });
  return { AND: conditions };
}

export function subscriberUrl(query: SubscriberQuery, page = query.page): string {
  return new URLSearchParams({
    q: query.q,
    status: query.status,
    source: query.source,
    page: String(page),
  }).toString();
}

/** Escape quotes, line breaks, and spreadsheet formula injection. */
function csvCell(value: string): string {
  const safe = /^[\s\u0000-\u001f]*[=+\-@]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function subscribersCsv(rows: readonly SubscriberRow[]): string {
  return (
    [
      'Email,Source,Status,Subscribed at (UTC)',
      ...rows.map((row) =>
        [row.email, row.source ?? '', row.status, row.createdAt.toISOString()]
          .map(csvCell)
          .join(','),
      ),
    ].join('\r\n') + '\r\n'
  );
}
