/**
 * Atomic unpublish and revision restoration (CMS03-C2).
 *
 * Both operations lock the page row, re-check the concurrency token, perform
 * an atomic conditional UPDATE, and write one typed AuditLog row in the same
 * transaction. Revisions are read-only here; published snapshots survive
 * restoration and are cleared only by unpublish.
 */

import { ROBOTICS_CONTENT_SCHEMA_VERSION } from '@/lib/content/robotics-content-schema';
import { VersionConflictError } from './content-draft-errors';
import { validateContentDocument } from './content-document-validator';
import { ArchivedPageError } from './content-publish-errors';
import type { PublishStore } from './content-publish-types';
import {
  nextRevisionToken,
  resolveActorRole,
  translatePersistenceFailure,
} from './content-persistence';
import { ContentPageNotFoundError, InvalidContentError } from './content-read-errors';
import { NotPublishedError, RevisionNotFoundError } from './content-state-errors';
import type {
  ContentRevisionRestoreRepository,
  ContentUnpublishRepository,
  RestoreCommand,
  RestoreResult,
  UnpublishCommand,
  UnpublishResult,
} from './content-state-types';

interface PageRow {
  id: string;
  schemaVersion: number;
  status: string;
  draftContent: unknown;
  publishedContent: unknown;
  publishedAt: Date | null;
  updatedAt: Date;
}

interface UpdatedRow {
  updatedAt: Date;
}

interface RevisionRow {
  revision: number;
  content: unknown;
}

function auditSummary(page: PageRow) {
  return {
    status: page.status,
    schemaVersion: page.schemaVersion,
    publishedAt: page.publishedAt?.toISOString() ?? null,
    hasPublishedContent: page.publishedAt !== null,
  };
}

async function lockPage(
  tx: {
    $queryRaw<T>(query: unknown, ...values: unknown[]): PromiseLike<T>;
  },
  key: string,
): Promise<PageRow> {
  const rows = await tx.$queryRaw<PageRow[]>`
    SELECT "id", "schemaVersion", "status", "draftContent", "publishedContent",
           "publishedAt", "updatedAt"
    FROM "ContentPage" WHERE "key" = ${key} FOR UPDATE
  `;
  const page = rows[0];
  if (!page) throw new ContentPageNotFoundError();
  if (page.schemaVersion !== ROBOTICS_CONTENT_SCHEMA_VERSION) throw new InvalidContentError();
  return page;
}

function requireFreshToken(page: PageRow, expectedUpdatedAt: string): void {
  if (page.updatedAt.getTime() !== new Date(expectedUpdatedAt).getTime()) {
    throw new VersionConflictError();
  }
}

export function createContentUnpublishRepository(store: PublishStore): ContentUnpublishRepository {
  return {
    async unpublish(command: UnpublishCommand): Promise<UnpublishResult> {
      try {
        return await store.$transaction(async (tx) => {
          const page = await lockPage(tx, command.key);
          if (page.status === 'ARCHIVED') throw new ArchivedPageError();
          if (page.status !== 'PUBLISHED') throw new NotPublishedError();
          requireFreshToken(page, command.expectedUpdatedAt);

          const nextUpdatedAt = nextRevisionToken(page.updatedAt, command.now);
          const updated = await tx.$queryRaw<UpdatedRow[]>`
            UPDATE "ContentPage"
            SET "status" = 'DRAFT',
                "publishedContent" = NULL,
                "publishedAt" = NULL,
                "updatedAt" = ${nextUpdatedAt},
                "updatedBy" = ${command.actor.userId}
            WHERE "key" = ${command.key} AND "updatedAt" = ${new Date(command.expectedUpdatedAt)}
            RETURNING "updatedAt"
          `;
          const applied = updated[0];
          if (!applied) throw new VersionConflictError();

          await tx.auditLog.create({
            data: {
              actorId: command.actor.userId,
              actorRole: resolveActorRole(command.actor.roles),
              action: 'CONTENT_PAGE_UNPUBLISHED',
              entityType: 'ContentPage',
              entityId: command.key,
              before: auditSummary(page),
              after: {
                ...auditSummary(page),
                status: 'DRAFT',
                publishedAt: null,
                hasPublishedContent: false,
                updatedAt: applied.updatedAt.toISOString(),
              },
              userAgent: 'content-unpublish-service',
              createdAt: command.now,
            },
          });

          return {
            key: command.key,
            status: 'DRAFT',
            publishedAt: null,
            schemaVersion: page.schemaVersion,
            updatedAt: applied.updatedAt.toISOString(),
          };
        });
      } catch (error) {
        translatePersistenceFailure(error);
      }
    },
  };
}

export function createContentRevisionRestoreRepository(
  store: PublishStore,
): ContentRevisionRestoreRepository {
  return {
    async restore(command: RestoreCommand): Promise<RestoreResult> {
      try {
        return await store.$transaction(async (tx) => {
          const page = await lockPage(tx, command.key);
          if (page.status === 'ARCHIVED') throw new ArchivedPageError();
          requireFreshToken(page, command.expectedUpdatedAt);

          const revisions = await tx.$queryRaw<RevisionRow[]>`
            SELECT "revision", "content"
            FROM "ContentPageRevision"
            WHERE "pageId" = ${page.id} AND "revision" = ${command.revision}
            LIMIT 1
          `;
          const revision = revisions[0];
          if (!revision) throw new RevisionNotFoundError();

          // A historical snapshot is only ever restored into a draft.
          const document = validateContentDocument(revision.content);
          const nextUpdatedAt = nextRevisionToken(page.updatedAt, command.now);
          const updated = await tx.$queryRaw<UpdatedRow[]>`
            UPDATE "ContentPage"
            SET "draftContent" = ${JSON.stringify(document)}::jsonb,
                "updatedAt" = ${nextUpdatedAt},
                "updatedBy" = ${command.actor.userId}
            WHERE "key" = ${command.key} AND "updatedAt" = ${new Date(command.expectedUpdatedAt)}
            RETURNING "updatedAt"
          `;
          const applied = updated[0];
          if (!applied) throw new VersionConflictError();

          await tx.auditLog.create({
            data: {
              actorId: command.actor.userId,
              actorRole: resolveActorRole(command.actor.roles),
              action: 'CONTENT_REVISION_RESTORED_TO_DRAFT',
              entityType: 'ContentPage',
              entityId: command.key,
              before: auditSummary(page),
              after: {
                ...auditSummary(page),
                updatedAt: applied.updatedAt.toISOString(),
                restoredRevision: command.revision,
              },
              userAgent: 'content-revision-restore-service',
              createdAt: command.now,
            },
          });

          return {
            key: command.key,
            revision: command.revision,
            status: page.status as RestoreResult['status'],
            publishedAt: page.publishedAt?.toISOString() ?? null,
            schemaVersion: page.schemaVersion,
            updatedAt: applied.updatedAt.toISOString(),
          };
        });
      } catch (error) {
        translatePersistenceFailure(error);
      }
    },
  };
}
