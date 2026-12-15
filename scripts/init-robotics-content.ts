/**
 * scripts/init-robotics-content.ts — Safe operational CLI for CMS05/CMS07.
 *
 * Idempotent, create-only initialization of the canonical `robotics`
 * ContentPage record and revision 1. Never overwrites existing draft,
 * published, archived, or intentionally unpublished records, and never
 * impersonates an administrator (`updatedBy = null`, `publishedBy = null`).
 *
 * Usage:
 *   node --experimental-strip-types --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/init-robotics-content.ts
 *   node --experimental-strip-types --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/init-robotics-content.ts --apply
 *   node --experimental-strip-types --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/init-robotics-content.ts --apply --production
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { Prisma, PrismaClient } from '../lib/generated/prisma/client.ts';
import { getCanonicalRoboticsInitialContent } from '../lib/content/robotics-initial-content.ts';
import { ROBOTICS_CONTENT_SCHEMA_VERSION } from '../lib/content/robotics-content-schema.ts';
import { utcPoolConfig } from '../server/db-timezone.ts';

const { Pool } = pg;
const ROBOTICS_KEY = 'robotics';

function loadDotEnv(): void {
  const envPath = resolve(process.cwd(), '.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)\s*=\s*(.*)/);
    if (!m) continue;
    const key = m[1];
    const raw = m[2].trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) process.env[key] = raw;
  }
}

function isLocalUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  loadDotEnv();
  const args = process.argv.slice(2);
  const applyMode = args.includes('--apply');
  const productionMode = args.includes('--production');

  const databaseUrl = process.env['DATABASE_URL'];
  if (!databaseUrl) {
    console.error('ERROR: DATABASE_URL is not set.');
    process.exit(1);
  }
  if (applyMode && !isLocalUrl(databaseUrl) && !productionMode) {
    console.error('ERROR: Refusing --apply on a non-local DATABASE_URL without --production.');
    process.exit(1);
  }

  const canonical = getCanonicalRoboticsInitialContent() as unknown as Prisma.InputJsonValue;
  const pool = new Pool(utcPoolConfig(databaseUrl));
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    const existing = await prisma.contentPage.findUnique({
      where: { key: ROBOTICS_KEY },
      select: { id: true, status: true },
    });

    if (existing) {
      console.log(`outcome=already_exists key=${ROBOTICS_KEY} status=${existing.status}`);
      return;
    }

    if (!applyMode) {
      console.log(`dry_run=true outcome=would_create key=${ROBOTICS_KEY} status=PUBLISHED`);
      return;
    }

    const now = new Date();
    try {
      const created = await prisma.contentPage.create({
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
        select: { id: true, status: true },
      });
      console.log(`outcome=created key=${ROBOTICS_KEY} id=${created.id} status=${created.status}`);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        console.log(`outcome=already_exists key=${ROBOTICS_KEY}`);
        return;
      }
      throw error;
    }
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Initialization failed.');
  process.exit(1);
});
