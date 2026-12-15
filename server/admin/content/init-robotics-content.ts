/**
 * Idempotent, create-only ContentPage initialization for `robotics` (CMS05).
 *
 * Never overwrites an existing draft, published snapshot, unpublished status,
 * or revision history. Must be invoked explicitly (never during public page render).
 */

import { Prisma } from '@/lib/generated/prisma/client';
import { getCanonicalRoboticsInitialContent } from '@/lib/content/robotics-initial-content';
import { ROBOTICS_CONTENT_SCHEMA_VERSION } from '@/lib/content/robotics-content-schema';
import { SUPPORTED_CONTENT_PAGE_KEYS } from './content-page-keys';

const ROBOTICS_KEY = SUPPORTED_CONTENT_PAGE_KEYS[0];

export interface InitRoboticsContentDb {
  contentPage: {
    findUnique(args: {
      where: { key: string };
      select: { id: true };
    }): Promise<{ id: string } | null>;
    create(args: {
      data: {
        key: string;
        status: 'PUBLISHED';
        schemaVersion: number;
        draftContent: Prisma.InputJsonValue;
        publishedContent: Prisma.InputJsonValue;
        publishedAt: Date;
        revisions: {
          create: {
            revision: number;
            content: Prisma.InputJsonValue;
            publishedAt: Date;
          };
        };
      };
      select: { id: true };
    }): Promise<{ id: string }>;
  };
}

export type InitRoboticsContentResult =
  | { outcome: 'created'; key: typeof ROBOTICS_KEY; id: string }
  | { outcome: 'already_exists'; key: typeof ROBOTICS_KEY };

export async function initializeRoboticsContentPage(
  db?: InitRoboticsContentDb,
  now: Date = new Date(),
): Promise<InitRoboticsContentResult> {
  const client = db ?? ((await import('@/server/db')).prisma as unknown as InitRoboticsContentDb);

  const existing = await client.contentPage.findUnique({
    where: { key: ROBOTICS_KEY },
    select: { id: true },
  });

  if (existing) {
    return { outcome: 'already_exists', key: ROBOTICS_KEY };
  }

  const canonical = getCanonicalRoboticsInitialContent() as unknown as Prisma.InputJsonValue;

  try {
    const created = await client.contentPage.create({
      data: {
        key: ROBOTICS_KEY,
        status: 'PUBLISHED',
        schemaVersion: ROBOTICS_CONTENT_SCHEMA_VERSION,
        draftContent: canonical,
        publishedContent: canonical,
        publishedAt: now,
        revisions: {
          create: {
            revision: 1,
            content: canonical,
            publishedAt: now,
          },
        },
      },
      select: { id: true },
    });

    return { outcome: 'created', key: ROBOTICS_KEY, id: created.id };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { outcome: 'already_exists', key: ROBOTICS_KEY };
    }
    throw error;
  }
}
