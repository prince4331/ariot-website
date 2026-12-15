/** Faithful transaction-client stub for repository-level draft tests (no DB). */

import {
  createPrismaContentDraftRepository,
  type ContentDraftStore,
  type DraftAuditCreateArgs,
  type DraftTxClient,
} from '@/server/admin/content/content-draft-repository';
import type {
  ContentDraftRepository,
  DraftSaveCommand,
} from '@/server/admin/content/content-draft-types';
import { ROBOTICS_CONTENT_SCHEMA_VERSION } from '@/lib/content/robotics-content-schema';
import { validDocument } from './robotics-content-fixtures.ts';

export interface StubPage {
  id: string;
  key: string;
  schemaVersion: number;
  status: string;
  draftContent: unknown;
  publishedContent: unknown;
  publishedAt: Date | null;
  updatedAt: Date;
}

export interface StubOptions {
  page?: StubPage | null;
  transactionError?: unknown;
  auditError?: unknown;
}

function pageRow(page: StubPage) {
  return {
    id: page.id,
    schemaVersion: page.schemaVersion,
    status: page.status,
    publishedAt: page.publishedAt,
    updatedAt: page.updatedAt,
  };
}

export function publishedStubPage(overrides: Partial<StubPage> = {}): StubPage {
  return {
    id: 'page-1',
    key: 'robotics',
    schemaVersion: ROBOTICS_CONTENT_SCHEMA_VERSION,
    status: 'PUBLISHED',
    draftContent: validDocument(),
    publishedContent: validDocument(),
    publishedAt: new Date('2025-12-31T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

export function draftCommand(overrides: Partial<DraftSaveCommand> = {}): DraftSaveCommand {
  return {
    key: 'robotics',
    document: validDocument(),
    expectedUpdatedAt: null,
    actor: { userId: 'admin-1', roles: ['CONTENT_ADMIN'] },
    now: new Date('2026-02-01T00:00:00.000Z'),
    ...overrides,
  };
}

export function repositoryStub(options: StubOptions = {}) {
  const state = { page: options.page ?? null };
  const sqlStatements: string[] = [];
  const insertValues: unknown[] = [];
  const updateValues: unknown[] = [];
  const auditCreates: Array<{ tx: DraftTxClient; args: DraftAuditCreateArgs }> = [];
  const txInstances: DraftTxClient[] = [];

  function createTx(): DraftTxClient {
    const tx: DraftTxClient = {
      $queryRaw<T>(query: unknown, ...values: unknown[]): PromiseLike<T> {
        const sql = Array.isArray(query) ? query.join(' ') : String(query);
        sqlStatements.push(sql);

        if (sql.includes('INSERT INTO "ContentPage"')) {
          insertValues.push(...values);
          if (state.page) return Promise.resolve([]) as unknown as PromiseLike<T>;
          // [id, key, schemaVersion, json, createdAt, updatedAt, actorId]
          state.page = {
            id: String(values[0]),
            key: String(values[1]),
            schemaVersion: Number(values[2]),
            status: 'DRAFT',
            draftContent: values[3],
            publishedContent: null,
            publishedAt: null,
            updatedAt: values[5] as Date,
          };
          return Promise.resolve([pageRow(state.page)]) as unknown as PromiseLike<T>;
        }

        if (sql.includes('FROM "ContentPage"')) {
          return Promise.resolve(
            state.page ? [pageRow(state.page)] : [],
          ) as unknown as PromiseLike<T>;
        }

        if (sql.includes('UPDATE "ContentPage"')) {
          updateValues.push(...values);
          const page = state.page;
          if (!page) return Promise.resolve([]) as unknown as PromiseLike<T>;
          // [json, nextUpdatedAt, actorId, key, expectedUpdatedAt]
          if (page.updatedAt.getTime() !== (values[4] as Date).getTime()) {
            return Promise.resolve([]) as unknown as PromiseLike<T>;
          }
          page.draftContent = values[0];
          page.updatedAt = values[1] as Date;
          return Promise.resolve([pageRow(page)]) as unknown as PromiseLike<T>;
        }

        return Promise.resolve([]) as unknown as PromiseLike<T>;
      },
      auditLog: {
        create(args: DraftAuditCreateArgs): PromiseLike<unknown> {
          auditCreates.push({ tx, args });
          if (options.auditError) throw options.auditError;
          return Promise.resolve({ id: 'audit-1' });
        },
      },
    };
    return tx;
  }

  const store: ContentDraftStore = {
    $transaction: async <T>(fn: (tx: DraftTxClient) => PromiseLike<T> | T): Promise<T> => {
      if (options.transactionError) throw options.transactionError;
      const tx = createTx();
      txInstances.push(tx);
      return await fn(tx);
    },
  };

  const repository: ContentDraftRepository = createPrismaContentDraftRepository(store);
  return {
    repository,
    page: () => state.page,
    sql: () => sqlStatements,
    insertValues,
    updateValues,
    auditCreates,
    txInstances,
  };
}
