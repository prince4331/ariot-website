/** Transaction stub for CMS03-C2 state repository tests (no database). */

import { Prisma } from '@/lib/generated/prisma/client';
import {
  createContentRevisionRestoreRepository,
  createContentUnpublishRepository,
} from '@/server/admin/content/content-state-repository';
import type { DraftAuditCreateArgs } from '@/server/admin/content/content-draft-repository';
import type { PublishStore, PublishTxClient } from '@/server/admin/content/content-publish-types';
import type { RestoreCommand, UnpublishCommand } from '@/server/admin/content/content-state-types';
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

interface StubRevision {
  pageId: string;
  revision: number;
  content: unknown;
}

export interface StateStubOptions {
  page?: Partial<StubPage>;
  missingPage?: boolean;
  revisions?: StubRevision[];
  transactionError?: unknown;
  auditError?: unknown;
}

/** Top-level data fields from the generated AuditLog model — no invented ones. */
const AUDIT_DATA_FIELDS: ReadonlySet<string> = new Set(
  Object.values(Prisma.AuditLogScalarFieldEnum),
);

/** Fail like the generated delegate does when given an unknown top-level field. */
function assertSupportedAuditData(args: DraftAuditCreateArgs): void {
  const unsupported = Object.keys(args.data).filter((field) => !AUDIT_DATA_FIELDS.has(field));
  if (unsupported.length > 0) {
    throw new Error(`Unsupported AuditLog field(s): ${unsupported.join(', ')}`);
  }
}

const TOKEN = '2026-01-01T00:00:00.000Z';
export const UNPUBLISH_INPUT: UnpublishCommand = {
  key: 'robotics',
  expectedUpdatedAt: TOKEN,
  actor: { userId: 'admin-1', roles: ['SUPER_ADMIN'] },
  now: new Date('2026-02-01T00:00:00.000Z'),
};
export const RESTORE_INPUT: RestoreCommand = { ...UNPUBLISH_INPUT, revision: 1 };

function basePage(overrides: Partial<StubPage> = {}): StubPage {
  return {
    id: 'page-1',
    schemaVersion: ROBOTICS_CONTENT_SCHEMA_VERSION,
    status: 'PUBLISHED',
    draftContent: validDocument(),
    publishedContent: validDocument(),
    publishedAt: new Date('2025-12-31T00:00:00.000Z'),
    updatedAt: new Date(TOKEN),
    ...overrides,
  };
}

export function validRevision(overrides: Partial<StubRevision> = {}): StubRevision {
  return { pageId: 'page-1', revision: 1, content: validDocument(), ...overrides };
}

export function stateRepositoryStub(options: StateStubOptions = {}) {
  const page = basePage(options.page);
  const revisions = options.revisions ?? [validRevision()];
  const sqlStatements: string[] = [];
  const updateValues: unknown[] = [];
  const auditCreates: DraftAuditCreateArgs[] = [];
  const txInstances: PublishTxClient[] = [];

  function createTx(): PublishTxClient {
    const tx: PublishTxClient = {
      $queryRaw<T>(query: unknown, ...values: unknown[]): PromiseLike<T> {
        const sql = Array.isArray(query) ? query.join(' ') : String(query);
        sqlStatements.push(sql);

        if (sql.includes('FOR UPDATE')) {
          if (options.missingPage) return Promise.resolve([]) as unknown as PromiseLike<T>;
          return Promise.resolve([
            {
              id: page.id,
              schemaVersion: page.schemaVersion,
              status: page.status,
              draftContent: page.draftContent,
              publishedContent: page.publishedContent,
              publishedAt: page.publishedAt,
              updatedAt: page.updatedAt,
            },
          ]) as unknown as PromiseLike<T>;
        }
        if (sql.includes('FROM "ContentPageRevision"')) {
          const rows = revisions
            .filter(
              (revision) =>
                revision.pageId === values[0] && revision.revision === Number(values[1]),
            )
            .map((revision) => ({ revision: revision.revision, content: revision.content }));
          return Promise.resolve(rows) as unknown as PromiseLike<T>;
        }
        if (sql.includes('UPDATE "ContentPage"')) {
          updateValues.push(...values);
          const unpublishing = sql.includes('"publishedContent" = NULL');
          const expected = unpublishing ? (values[3] as Date) : (values[4] as Date);
          if (page.updatedAt.getTime() !== expected.getTime()) {
            return Promise.resolve([]) as unknown as PromiseLike<T>;
          }
          if (unpublishing) {
            page.status = 'DRAFT';
            page.publishedContent = null;
            page.publishedAt = null;
            page.updatedAt = values[0] as Date;
          } else {
            page.draftContent = JSON.parse(String(values[0]));
            page.updatedAt = values[1] as Date;
          }
          return Promise.resolve([{ updatedAt: page.updatedAt }]) as unknown as PromiseLike<T>;
        }
        return Promise.resolve([]) as unknown as PromiseLike<T>;
      },
      mediaAsset: {
        findMany() {
          return Promise.resolve([]);
        },
      },
      auditLog: {
        create(args: DraftAuditCreateArgs): PromiseLike<unknown> {
          assertSupportedAuditData(args);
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
      const auditCount = auditCreates.length;
      const tx = createTx();
      txInstances.push(tx);
      try {
        return await fn(tx);
      } catch (error) {
        // Simulated rollback — not real PostgreSQL transaction behavior.
        Object.assign(page, snapshot);
        auditCreates.length = auditCount;
        throw error;
      }
    },
  };

  return {
    store,
    unpublishRepository: createContentUnpublishRepository(store),
    restoreRepository: createContentRevisionRestoreRepository(store),
    page,
    revisions,
    sql: () => sqlStatements,
    updateValues,
    auditCreates,
    txInstances,
  };
}

export function sameInstant(iso = TOKEN) {
  return new Date(iso);
}
