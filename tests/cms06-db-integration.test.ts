/**
 * CMS06 real PostgreSQL integration tests against isolated `ariot_cms06_test`.
 * Exercises real Prisma repositories, services, media policy, audit logs, and
 * public state resolution. Never touches primary or production databases.
 */

import { describe, it, before, after } from 'node:test';
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../lib/generated/prisma/client.ts';
import { utcPoolConfig } from '../server/db-timezone.ts';
import { getCanonicalRoboticsInitialContent } from '../lib/content/robotics-initial-content.ts';
import { initializeRoboticsContentPage } from '../server/admin/content/init-robotics-content.ts';
import { createContentDraftSaver } from '../server/admin/content/save-content-draft.ts';
import { createContentPublisher } from '../server/admin/content/publish-content-page.ts';
import { createContentUnpublisher } from '../server/admin/content/unpublish-content-page.ts';
import { createContentRevisionRestorer } from '../server/admin/content/restore-content-revision.ts';
import { createPublishMediaValidator } from '../server/admin/content/content-media-validator.ts';
import { createStaticFileChecker } from '../server/admin/content/content-static-assets.ts';
import {
  resolvePublicRoboticsContent,
  type PublicContentPageRow,
} from '../server/public/robotics-content.ts';
import { VersionConflictError } from '../server/admin/content/content-draft-errors.ts';
import { InvalidMediaReferenceError } from '../server/admin/content/content-publish-errors.ts';
import { createPrismaContentDraftRepository } from '../server/admin/content/content-draft-repository.ts';
import { createPrismaContentPublishRepository } from '../server/admin/content/content-publish-repository.ts';
import {
  createContentRevisionRestoreRepository,
  createContentUnpublishRepository,
} from '../server/admin/content/content-state-repository.ts';

function getTestDbUrl(): string {
  const envPath = resolve(process.cwd(), '.env');
  if (!existsSync(envPath)) throw new Error('.env not found');
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^DATABASE_URL\s*=\s*(.*)/);
    if (m) {
      const base = m[1].trim().replace(/^["']|["']$/g, '');
      const testUrl = base.replace(/\/[^/?]+(\?|$)/, '/ariot_cms06_test$1');
      assert.ok(testUrl.includes('localhost') || testUrl.includes('127.0.0.1'));
      assert.ok(testUrl.includes('ariot_cms06_test'));
      return testUrl;
    }
  }
  throw new Error('DATABASE_URL not found');
}

const TEST_URL = getTestDbUrl();
let pool: pg.Pool;
let db: PrismaClient;
const actor = { userId: 'cms06_admin_1', roles: ['SUPER_ADMIN'] };

describe('CMS06 real PostgreSQL integration', () => {
  before(async () => {
    pool = new pg.Pool(utcPoolConfig(TEST_URL));
    db = new PrismaClient({ adapter: new PrismaPg(pool) });
    await db.auditLog.deleteMany({});
    await db.contentPageRevision.deleteMany({});
    await db.contentPage.deleteMany({});
    await db.mediaAsset.deleteMany({});
    await db.user.deleteMany({ where: { id: 'cms06_admin_1' } });
    await db.user.create({
      data: {
        id: 'cms06_admin_1',
        email: 'cms06-admin@test.local',
        name: 'CMS06 Admin',
        emailVerified: true,
      },
    });
  });

  after(async () => {
    await db.$disconnect();
    await pool.end();
  });

  const makePublicDeps = () => ({
    findPublishedPage: async (key: string) => {
      const rows = await db.$queryRaw<PublicContentPageRow[]>`
        SELECT "status", "schemaVersion", "publishedContent", "publishedAt"
        FROM "ContentPage" WHERE "key" = ${key} LIMIT 1
      `;
      return rows[0] ?? null;
    },
    findMediaAssets: (ids: string[]) =>
      db.mediaAsset.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          kind: true,
          mime: true,
          storageKey: true,
          cdnUrl: true,
          isPublic: true,
          deletedAt: true,
        },
      }),
  });

  it('initialization is create-only, concurrent-safe, and never 404s public Robotics', async () => {
    const preInit = await resolvePublicRoboticsContent(makePublicDeps());
    assert.equal(preInit.kind, 'fallback_static');

    const [r1, r2] = await Promise.all([
      initializeRoboticsContentPage(db as never),
      initializeRoboticsContentPage(db as never),
    ]);
    assert.ok([r1.outcome, r2.outcome].includes('created'));
    assert.ok([r1.outcome, r2.outcome].includes('already_exists'));

    const postInit = await resolvePublicRoboticsContent(makePublicDeps());
    assert.equal(postInit.kind, 'published');
  });

  it('draft save, optimistic concurrency, publish, unpublish, restore, and audit log work end-to-end', async () => {
    const draftRepo = createPrismaContentDraftRepository(db as never);
    const pubRepo = createPrismaContentPublishRepository(
      db as never,
      createPublishMediaValidator(createStaticFileChecker()),
    );
    const unpublishRepo = createContentUnpublishRepository(db as never);
    const restoreRepo = createContentRevisionRestoreRepository(db as never);

    const saveDraft = createContentDraftSaver({
      authorize: async () => actor,
      repository: draftRepo,
    });
    const publishPage = createContentPublisher({
      authorize: async () => actor,
      repository: pubRepo,
    });
    const unpublishPage = createContentUnpublisher({
      authorize: async () => actor,
      repository: unpublishRepo,
    });
    const restoreRev = createContentRevisionRestorer({
      authorize: async () => actor,
      repository: restoreRepo,
    });

    const page = await db.contentPage.findUniqueOrThrow({ where: { key: 'robotics' } });
    const v2 = getCanonicalRoboticsInitialContent();
    v2.hero.heading = 'CMS06 Real DB v2';

    const saved = await saveDraft({
      key: 'robotics',
      document: v2,
      expectedUpdatedAt: page.updatedAt.toISOString(),
    });
    await assert.rejects(
      () =>
        saveDraft({
          key: 'robotics',
          document: v2,
          expectedUpdatedAt: page.updatedAt.toISOString(),
        }),
      VersionConflictError,
    );

    // Public still sees v1 until published
    const beforePub = await resolvePublicRoboticsContent(makePublicDeps());
    assert.equal(beforePub.kind, 'published');
    if (beforePub.kind === 'published')
      assert.equal(beforePub.document.hero.heading, 'Meet ARIOT CleanBot.');

    // Publish v2 -> public sees v2
    const pub = await publishPage({ key: 'robotics', expectedUpdatedAt: saved.updatedAt });
    const afterPub = await resolvePublicRoboticsContent(makePublicDeps());
    assert.equal(afterPub.kind, 'published');
    if (afterPub.kind === 'published')
      assert.equal(afterPub.document.hero.heading, 'CMS06 Real DB v2');

    // Unpublish -> public unavailable (never static fallback)
    const unpub = await unpublishPage({ key: 'robotics', expectedUpdatedAt: pub.updatedAt });
    const afterUnpub = await resolvePublicRoboticsContent(makePublicDeps());
    assert.deepEqual(afterUnpub, { kind: 'unavailable', reason: 'unpublished' });

    // Restore rev 1 -> draft only (still unpublished)
    const restored = await restoreRev({
      key: 'robotics',
      revision: 1,
      expectedUpdatedAt: unpub.updatedAt,
    });
    assert.equal(restored.status, 'DRAFT');
    await publishPage({ key: 'robotics', expectedUpdatedAt: restored.updatedAt });
    const afterRepub = await resolvePublicRoboticsContent(makePublicDeps());
    assert.equal(afterRepub.kind, 'published');
    if (afterRepub.kind === 'published')
      assert.equal(afterRepub.document.hero.heading, 'Meet ARIOT CleanBot.');

    const audits = await db.auditLog.findMany({ where: { entityType: 'ContentPage' } });
    assert.ok(audits.length >= 4);
  });

  it('enforces real MediaAsset eligibility and safe public state resolution', async () => {
    const pubRepo = createPrismaContentPublishRepository(
      db as never,
      createPublishMediaValidator(createStaticFileChecker()),
    );
    const draftRepo = createPrismaContentDraftRepository(db as never);
    const saveDraft = createContentDraftSaver({
      authorize: async () => actor,
      repository: draftRepo,
    });
    const publishPage = createContentPublisher({
      authorize: async () => actor,
      repository: pubRepo,
    });

    await db.mediaAsset.createMany({
      data: [
        {
          id: 'm_pub',
          kind: 'IMAGE',
          mime: 'image/webp',
          sizeBytes: BigInt(100),
          storageKey: 'uploads/pub.webp',
          variants: Prisma.JsonNull,
          tags: Prisma.JsonNull,
          isPublic: true,
        },
        {
          id: 'm_priv',
          kind: 'IMAGE',
          mime: 'image/webp',
          sizeBytes: BigInt(100),
          storageKey: 'uploads/priv.webp',
          variants: Prisma.JsonNull,
          tags: Prisma.JsonNull,
          isPublic: false,
        },
        {
          id: 'm_del',
          kind: 'IMAGE',
          mime: 'image/webp',
          sizeBytes: BigInt(100),
          storageKey: 'uploads/del.webp',
          variants: Prisma.JsonNull,
          tags: Prisma.JsonNull,
          isPublic: true,
          deletedAt: new Date(),
        },
      ],
    });

    const page = await db.contentPage.findUniqueOrThrow({ where: { key: 'robotics' } });
    const badDoc = getCanonicalRoboticsInitialContent();
    badDoc.hero.image = { kind: 'media-asset', mediaId: 'm_priv', alt: 'Private img' };
    const s1 = await saveDraft({
      key: 'robotics',
      document: badDoc,
      expectedUpdatedAt: page.updatedAt.toISOString(),
    });
    await assert.rejects(
      () => publishPage({ key: 'robotics', expectedUpdatedAt: s1.updatedAt }),
      InvalidMediaReferenceError,
    );

    const goodDoc = getCanonicalRoboticsInitialContent();
    goodDoc.hero.image = { kind: 'media-asset', mediaId: 'm_pub', alt: 'Public img' };
    const s2 = await saveDraft({
      key: 'robotics',
      document: goodDoc,
      expectedUpdatedAt: s1.updatedAt,
    });
    await publishPage({ key: 'robotics', expectedUpdatedAt: s2.updatedAt });

    const pubRes = await resolvePublicRoboticsContent(makePublicDeps());
    assert.equal(pubRes.kind, 'published');
    if (pubRes.kind === 'published')
      assert.equal(pubRes.resolvedMedia.heroImage.src, '/uploads/pub.webp');

    // Archived & corrupted states
    await db.contentPage.update({ where: { key: 'robotics' }, data: { status: 'ARCHIVED' } });
    assert.deepEqual(await resolvePublicRoboticsContent(makePublicDeps()), {
      kind: 'unavailable',
      reason: 'archived',
    });

    await db.contentPage.update({
      where: { key: 'robotics' },
      data: {
        status: 'PUBLISHED',
        publishedContent: { corrupt: true } as unknown as Prisma.InputJsonValue,
      },
    });
    assert.deepEqual(await resolvePublicRoboticsContent(makePublicDeps()), {
      kind: 'invalid',
      reason: 'invalid_document',
    });
  });
});
