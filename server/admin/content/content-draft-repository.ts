/**
 * Transactional ContentPage draft persistence (CMS03-B2-R).
 *
 * The generated Prisma client has no ContentPage delegate, so page writes use
 * parameterized raw SQL. AuditLog DOES have a generated delegate, so the audit
 * row is written with `tx.auditLog.create()` in the same transaction.
 * Both the store and transaction client are injected: production passes the
 * shared Prisma client, tests pass a faithful stub. No interpolation, no
 * regeneration, no publishing fields.
 */

import { randomUUID } from 'node:crypto';
import type { Prisma } from '@/lib/generated/prisma/client';
import { ROBOTICS_CONTENT_SCHEMA_VERSION } from '@/lib/content/robotics-content-schema';
import { VersionConflictError } from './content-draft-errors';
import { ContentPageNotFoundError, InvalidContentError } from './content-read-errors';
import {
  nextRevisionToken,
  resolveActorRole,
  translatePersistenceFailure,
} from './content-persistence';
import type {
  ContentDraftRepository,
  DraftSaveCommand,
  DraftSaveResult,
} from './content-draft-types';

/** Narrow view of the interactive-transaction client used by this repository. */
export interface DraftTxClient {
  $queryRaw<T = unknown>(query: unknown, ...values: unknown[]): PromiseLike<T>;
  auditLog: {
    create(args: DraftAuditCreateArgs): PromiseLike<unknown>;
  };
}

/**
 * Exact field set accepted by the generated `auditLog.create` delegate for CMS
 * audit rows. Derived from Prisma's unchecked create-input type (the variant
 * used because `actorId` is supplied directly) so unsupported top-level fields
 * such as `revision` are rejected at compile time. `actorRole` is widened to
 * `string | null` to match `resolveActorRole()`; every other field keeps its
 * generated type.
 */
export type ContentAuditData = Omit<
  Pick<
    Prisma.AuditLogUncheckedCreateInput,
    | 'actorId'
    | 'actorRole'
    | 'action'
    | 'entityType'
    | 'entityId'
    | 'before'
    | 'after'
    | 'userAgent'
    | 'createdAt'
  >,
  'actorRole'
> & { actorRole: string | null };

export interface DraftAuditCreateArgs {
  data: ContentAuditData;
}

export interface ContentDraftStore {
  $transaction<T>(fn: (tx: DraftTxClient) => PromiseLike<T> | T): Promise<T>;
}

interface ContentRow {
  id: string;
  schemaVersion: number;
  status: string;
  publishedAt: Date | null;
  updatedAt: Date;
}

function auditSummary(row: ContentRow) {
  return {
    schemaVersion: row.schemaVersion,
    status: row.status,
    hasPublishedContent: row.publishedAt !== null,
  };
}

export function createPrismaContentDraftRepository(
  store: ContentDraftStore,
): ContentDraftRepository {
  return {
    async saveDraft(command: DraftSaveCommand): Promise<DraftSaveResult> {
      try {
        return await store.$transaction(async (tx) => {
          const documentJson = JSON.stringify(command.document);
          const actorRole = resolveActorRole(command.actor.roles);

          let row: ContentRow;
          let beforeRow: ContentRow | null = null;
          let outcome: 'created' | 'updated';

          if (command.expectedUpdatedAt === null) {
            // Prisma's cuid() default is NOT a DB default — supply the PK.
            const id = randomUUID();
            const inserted = await tx.$queryRaw<ContentRow[]>`
              INSERT INTO "ContentPage"
                ("id", "key", "schemaVersion", "status", "draftContent", "createdAt", "updatedAt", "updatedBy")
              VALUES
                (${id}, ${command.key}, ${ROBOTICS_CONTENT_SCHEMA_VERSION}, 'DRAFT',
                 ${documentJson}::jsonb, ${command.now}, ${command.now}, ${command.actor.userId})
              ON CONFLICT ("key") DO NOTHING
              RETURNING "id", "schemaVersion", "status", "publishedAt", "updatedAt"
            `;
            const created = inserted[0];
            if (!created) throw new VersionConflictError();
            row = created;
            outcome = 'created';
          } else {
            const current = await tx.$queryRaw<ContentRow[]>`
              SELECT "id", "schemaVersion", "status", "publishedAt", "updatedAt"
              FROM "ContentPage" WHERE "key" = ${command.key} LIMIT 1
            `;
            const existing = current[0];
            if (!existing) throw new ContentPageNotFoundError();
            // Never let a v1 draft overwrite a future-version document.
            if (existing.schemaVersion !== ROBOTICS_CONTENT_SCHEMA_VERSION) {
              throw new InvalidContentError();
            }
            if (existing.updatedAt.getTime() !== new Date(command.expectedUpdatedAt).getTime()) {
              throw new VersionConflictError();
            }
            beforeRow = existing;

            // Strictly advance the token even on a backward or same-ms clock.
            const nextUpdatedAt = nextRevisionToken(existing.updatedAt, command.now);
            const updated = await tx.$queryRaw<ContentRow[]>`
              UPDATE "ContentPage"
              SET "draftContent" = ${documentJson}::jsonb,
                  "updatedAt" = ${nextUpdatedAt},
                  "updatedBy" = ${command.actor.userId}
              WHERE "key" = ${command.key} AND "updatedAt" = ${new Date(command.expectedUpdatedAt)}
              RETURNING "id", "schemaVersion", "status", "publishedAt", "updatedAt"
            `;
            const next = updated[0];
            if (!next) throw new VersionConflictError();
            row = next;
            outcome = 'updated';
          }

          // Typed delegate in the SAME transaction; summary metadata only.
          await tx.auditLog.create({
            data: {
              actorId: command.actor.userId,
              actorRole,
              action: outcome === 'created' ? 'CONTENT_DRAFT_CREATED' : 'CONTENT_DRAFT_UPDATED',
              entityType: 'ContentPage',
              entityId: command.key,
              ...(beforeRow ? { before: auditSummary(beforeRow) } : {}),
              after: { ...auditSummary(row), updatedAt: row.updatedAt.toISOString() },
              userAgent: 'content-draft-save',
              createdAt: command.now,
            },
          });

          return {
            key: command.key,
            outcome,
            schemaVersion: row.schemaVersion,
            updatedAt: row.updatedAt.toISOString(),
          };
        });
      } catch (error) {
        translatePersistenceFailure(error);
      }
    },
  };
}
