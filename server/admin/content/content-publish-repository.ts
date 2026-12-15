/**
 * Atomic ContentPage publishing (CMS03-C1).
 *
 * One transaction: lock the page, check token/status/version, validate the
 * stored draft and its media, allocate the next revision, publish, advance the
 * token, insert one Revision snapshot and one AuditLog row. Raw SQL is used only
 * where generated delegates do not exist; it is always parameterized.
 */

import { randomUUID } from 'node:crypto';
import { ROBOTICS_CONTENT_SCHEMA_VERSION } from '@/lib/content/robotics-content-schema';
import { VersionConflictError } from './content-draft-errors';
import { validateContentDocument } from './content-document-validator';
import { ArchivedPageError } from './content-publish-errors';
import {
  nextRevisionToken,
  resolveActorRole,
  translatePersistenceFailure,
} from './content-persistence';
import { ContentPageNotFoundError, InvalidContentError } from './content-read-errors';
import type {
  ContentPublishRepository,
  PublishCommand,
  PublishResult,
  PublishStore,
  ValidatePublishMediaFn,
} from './content-publish-types';

const ALLOWED_STATUSES: readonly string[] = ['DRAFT', 'PUBLISHED'];

interface PublishPageRow {
  id: string;
  schemaVersion: number;
  status: string;
  draftContent: unknown;
  publishedAt: Date | null;
  updatedAt: Date;
}

interface RevisionCounterRow {
  next: number;
}

interface PublishedRow {
  publishedAt: Date;
  updatedAt: Date;
}

export function createPrismaContentPublishRepository(
  store: PublishStore,
  validateMedia: ValidatePublishMediaFn,
): ContentPublishRepository {
  return {
    async publish(command: PublishCommand): Promise<PublishResult> {
      try {
        return await store.$transaction(async (tx) => {
          const rows = await tx.$queryRaw<PublishPageRow[]>`
            SELECT "id", "schemaVersion", "status", "draftContent", "publishedAt", "updatedAt"
            FROM "ContentPage" WHERE "key" = ${command.key} FOR UPDATE
          `;
          const page = rows[0];
          if (!page) throw new ContentPageNotFoundError();
          if (page.schemaVersion !== ROBOTICS_CONTENT_SCHEMA_VERSION)
            throw new InvalidContentError();
          if (!ALLOWED_STATUSES.includes(page.status)) throw new ArchivedPageError();
          if (page.updatedAt.getTime() !== new Date(command.expectedUpdatedAt).getTime()) {
            throw new VersionConflictError();
          }

          // Reuse the CMS01 validator against the saved server-side draft.
          const document = validateContentDocument(page.draftContent);
          await validateMedia(tx, document);

          // The page row is locked, so concurrent publishers serialize here;
          // the (pageId, revision) unique constraint is the final guard.
          const counters = await tx.$queryRaw<RevisionCounterRow[]>`
            SELECT COALESCE(MAX("revision"), 0) + 1 AS "next"
            FROM "ContentPageRevision" WHERE "pageId" = ${page.id}
          `;
          const revision = Number(counters[0]?.next);
          if (!Number.isInteger(revision) || revision < 1) throw new InvalidContentError();

          const publishedAt = command.now;
          const nextUpdatedAt = nextRevisionToken(page.updatedAt, command.now);
          const published = await tx.$queryRaw<PublishedRow[]>`
            UPDATE "ContentPage"
            SET "publishedContent" = ${JSON.stringify(document)}::jsonb,
                "status" = 'PUBLISHED',
                "publishedAt" = ${publishedAt},
                "updatedAt" = ${nextUpdatedAt},
                "updatedBy" = ${command.actor.userId}
            WHERE "key" = ${command.key} AND "updatedAt" = ${new Date(command.expectedUpdatedAt)}
            RETURNING "publishedAt", "updatedAt"
          `;
          const applied = published[0];
          if (!applied) throw new VersionConflictError();

          // Explicit PK: cuid() is a client default, not a database default.
          await tx.$queryRaw`
            INSERT INTO "ContentPageRevision"
              ("id", "pageId", "revision", "content", "publishedAt", "publishedBy")
            VALUES
              (${randomUUID()}, ${page.id}, ${revision},
               ${JSON.stringify(document)}::jsonb, ${publishedAt}, ${command.actor.userId})
          `;

          const actorRole = resolveActorRole(command.actor.roles);
          await tx.auditLog.create({
            data: {
              actorId: command.actor.userId,
              actorRole,
              action: 'CONTENT_PAGE_PUBLISHED',
              entityType: 'ContentPage',
              entityId: command.key,
              before: {
                status: page.status,
                schemaVersion: page.schemaVersion,
                publishedAt: page.publishedAt?.toISOString() ?? null,
                revision: revision - 1,
              },
              after: {
                status: 'PUBLISHED',
                schemaVersion: page.schemaVersion,
                publishedAt: applied.publishedAt.toISOString(),
                revision,
              },
              userAgent: 'content-publish-service',
              createdAt: publishedAt,
            },
          });

          return {
            key: command.key,
            status: 'PUBLISHED',
            schemaVersion: page.schemaVersion,
            publishedAt: applied.publishedAt.toISOString(),
            revision,
            updatedAt: applied.updatedAt.toISOString(),
          };
        });
      } catch (error) {
        translatePersistenceFailure(error);
      }
    },
  };
}
