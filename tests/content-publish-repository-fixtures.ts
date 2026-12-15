/** Transaction-client stub for repository-level publishing tests (no DB). */

import { createPublishMediaValidator } from '@/server/admin/content/content-media-validator';
import { createPrismaContentPublishRepository } from '@/server/admin/content/content-publish-repository';
import type { DraftAuditCreateArgs } from '@/server/admin/content/content-draft-repository';
import type {
  ContentPublishRepository,
  PublishCommand,
  PublishStore,
  PublishTxClient,
  ValidatePublishMediaFn,
} from '@/server/admin/content/content-publish-types';
import type { MediaAssetRow } from '@/server/admin/content/content-media-validator';
import { ROBOTICS_CONTENT_SCHEMA_VERSION } from '@/lib/content/robotics-content-schema';
import { validDocument } from './robotics-content-fixtures.ts';

interface StubPage {
  id: string;
  schemaVersion: number;
  status: string;
  draftContent: unknown;
  publishedContent: unknown;
  publishedAt: Date | null;
  updatedAt: Date;
}

export interface PublishStubOptions {
  page?: Partial<StubPage>;
  mediaRows?: MediaAssetRow[];
  maxRevision?: number;
  transactionError?: unknown;
  auditError?: unknown;
  revisionInsertError?: unknown;
  validateMedia?: ValidatePublishMediaFn;
}

export function validMediaRows(): MediaAssetRow[] {
  return [
    {
      id: 'media_cleanbot_hero_01',
      kind: 'IMAGE',
      mime: 'image/webp',
      isPublic: true,
      deletedAt: null,
    },
  ];
}

const defaultValidateMedia = createPublishMediaValidator(() => true);

function basePage(overrides: Partial<StubPage> = {}): StubPage {
  return {
    id: 'page-1',
    schemaVersion: ROBOTICS_CONTENT_SCHEMA_VERSION,
    status: 'DRAFT',
    draftContent: validDocument(),
    publishedContent: null,
    publishedAt: null,
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

export function publishCommand(overrides: Partial<PublishCommand> = {}): PublishCommand {
  return {
    key: 'robotics',
    expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
    actor: { userId: 'admin-1', roles: ['SUPER_ADMIN'] },
    now: new Date('2026-02-01T00:00:00.000Z'),
    ...overrides,
  };
}

export function publishRepositoryStub(options: PublishStubOptions = {}) {
  const page = basePage(options.page);
  const revisions: Array<{ id: string; pageId: string; revision: number; content: unknown }> = [];
  const sqlStatements: string[] = [];
  const updateValues: unknown[] = [];
  const insertValues: unknown[] = [];
  const auditCreates: DraftAuditCreateArgs[] = [];
  const txInstances: PublishTxClient[] = [];

  function createTx(): PublishTxClient {
    const tx: PublishTxClient = {
      $queryRaw<T>(query: unknown, ...values: unknown[]): PromiseLike<T> {
        const sql = Array.isArray(query) ? query.join(' ') : String(query);
        sqlStatements.push(sql);

        if (sql.includes('FOR UPDATE')) {
          return Promise.resolve([
            {
              id: page.id,
              schemaVersion: page.schemaVersion,
              status: page.status,
              draftContent: page.draftContent,
              publishedAt: page.publishedAt,
              updatedAt: page.updatedAt,
            },
          ]) as unknown as PromiseLike<T>;
        }
        if (sql.includes('COALESCE(MAX("revision")')) {
          return Promise.resolve([
            { next: (options.maxRevision ?? 0) + 1 },
          ]) as unknown as PromiseLike<T>;
        }
        if (sql.includes('UPDATE "ContentPage"')) {
          updateValues.push(...values);
          // [json, publishedAt, nextUpdatedAt, actorId, key, expected]
          if (page.updatedAt.getTime() !== (values[5] as Date).getTime()) {
            return Promise.resolve([]) as unknown as PromiseLike<T>;
          }
          // JSONB columns are returned as parsed objects by the pg driver.
          page.publishedContent = JSON.parse(String(values[0]));
          page.publishedAt = values[1] as Date;
          page.status = 'PUBLISHED';
          page.updatedAt = values[2] as Date;
          return Promise.resolve([
            { publishedAt: page.publishedAt, updatedAt: page.updatedAt },
          ]) as unknown as PromiseLike<T>;
        }
        if (sql.includes('INSERT INTO "ContentPageRevision"')) {
          insertValues.push(...values);
          if (options.revisionInsertError) throw options.revisionInsertError;
          revisions.push({
            id: String(values[0]),
            pageId: String(values[1]),
            revision: Number(values[2]),
            content: values[3],
          });
          return Promise.resolve([]) as unknown as PromiseLike<T>;
        }
        return Promise.resolve([]) as unknown as PromiseLike<T>;
      },
      mediaAsset: {
        findMany(): PromiseLike<MediaAssetRow[]> {
          return Promise.resolve(options.mediaRows ?? validMediaRows());
        },
      },
      auditLog: {
        create(args: DraftAuditCreateArgs): PromiseLike<unknown> {
          auditCreates.push(args);
          if (options.auditError) throw options.auditError;
          return Promise.resolve({ id: 'audit-1' });
        },
      },
    };
    return tx;
  }

  const store: PublishStore = {
    $transaction: async <T>(fn: (tx: PublishTxClient) => PromiseLike<T> | T): Promise<T> => {
      if (options.transactionError) throw options.transactionError;
      const snapshot = { ...page };
      const revisionCount = revisions.length;
      const auditCount = auditCreates.length;
      const tx = createTx();
      txInstances.push(tx);
      try {
        return await fn(tx);
      } catch (error) {
        // Simulated rollback — not a real PostgreSQL transaction.
        Object.assign(page, snapshot);
        revisions.length = revisionCount;
        auditCreates.length = auditCount;
        throw error;
      }
    },
  };

  const repository: ContentPublishRepository = createPrismaContentPublishRepository(
    store,
    options.validateMedia ?? defaultValidateMedia,
  );

  return {
    repository,
    page,
    revisions,
    sql: () => sqlStatements,
    updateValues,
    insertValues,
    auditCreates,
    txInstances,
  };
}
