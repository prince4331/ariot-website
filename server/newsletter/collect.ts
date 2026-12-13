import type { Prisma } from '@/lib/generated/prisma/client';
import type { NewsletterInput } from '@/lib/validators/newsletter';

type Insert = (args: Prisma.NewsletterCreateManyArgs) => PromiseLike<{ count: number }>;

/** Atomic, case-insensitive deduplication via the existing CITEXT unique index.
 * Existing opt-out and confirmation states are never overwritten.
 * New entries await future email verification; no mail is sent here.
 */
export function createNewsletterCollector(insert: Insert) {
  return async (input: NewsletterInput): Promise<void> => {
    await insert({
      data: {
        email: input.email.trim().toLowerCase(),
        source: input.source.trim() || null,
        status: 'PENDING',
      },
      skipDuplicates: true,
    });
  };
}

export async function collectNewsletter(input: NewsletterInput): Promise<void> {
  // Lazy import keeps the route buildable without a database configuration.
  const { prisma } = await import('@/server/db');
  await createNewsletterCollector((args) => prisma.newsletter.createMany(args))(input);
}
