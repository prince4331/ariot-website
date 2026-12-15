/** Narrow fixtures for the CMS03-B2 draft-save unit tests (no DB). */

import { PERMISSIONS, ROLE_PERMISSION_SETS, hasPermission } from '@/server/auth/permission-catalog';
import { AuthorizationError } from '@/server/auth/errors';
import { createContentDraftSaver } from '@/server/admin/content/save-content-draft';
import {
  DatabaseFailureError,
  VersionConflictError,
} from '@/server/admin/content/content-draft-errors';
import type {
  ContentActor,
  ContentDraftRepository,
  DraftSaveCommand,
} from '@/server/admin/content/content-draft-types';
import { ROBOTICS_CONTENT_SCHEMA_VERSION } from '@/lib/content/robotics-content-schema';
import { validDocument } from './robotics-content-fixtures.ts';

export type Role = keyof typeof ROLE_PERMISSION_SETS;

export interface StoredPage {
  key: string;
  status: string;
  schemaVersion: number;
  draftContent: unknown;
  publishedContent: unknown;
  publishedAt: string | null;
  updatedAt: string;
}

export interface AuditEntry {
  action: string;
  actorId: string;
  actorRole: string | null;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
}

export function authorizeAs(role: Role): () => Promise<ContentActor> {
  return async () => {
    if (!hasPermission(ROLE_PERMISSION_SETS[role], PERMISSIONS.content.write)) {
      throw new AuthorizationError();
    }
    return { userId: 'admin-1', roles: [role] };
  };
}

export function publishedPage(updatedAt = '2026-01-01T00:00:00.000Z'): StoredPage {
  return {
    key: 'robotics',
    status: 'PUBLISHED',
    schemaVersion: ROBOTICS_CONTENT_SCHEMA_VERSION,
    draftContent: validDocument(),
    publishedContent: validDocument(),
    publishedAt: '2025-12-31T00:00:00.000Z',
    updatedAt,
  };
}

export function summary(page: StoredPage) {
  return {
    schemaVersion: page.schemaVersion,
    status: page.status,
    hasPublishedContent: page.publishedAt !== null,
  };
}

/**
 * Simulates a transactional unit: mutations and audit rows are written together,
 * and a forced audit failure leaves both untouched. This is NOT a real DB check.
 */
export function fakeRepository(
  initial: StoredPage | null,
  options: { concurrentCreate?: boolean; failAudit?: boolean } = {},
) {
  let page = initial;
  const audits: AuditEntry[] = [];
  let lastCommand: DraftSaveCommand | null = null;
  let saveCalls = 0;

  const repository: ContentDraftRepository = {
    async saveDraft(command) {
      saveCalls += 1;
      lastCommand = command;
      if (options.failAudit) throw new DatabaseFailureError();

      if (command.expectedUpdatedAt === null) {
        if (page || options.concurrentCreate) throw new VersionConflictError();
        page = {
          key: command.key,
          status: 'DRAFT',
          schemaVersion: command.document.schemaVersion,
          draftContent: command.document,
          publishedContent: null,
          publishedAt: null,
          updatedAt: command.now.toISOString(),
        };
        audits.push({
          action: 'CONTENT_DRAFT_CREATED',
          actorId: command.actor.userId,
          actorRole: command.actor.roles[0] ?? null,
          entityType: 'ContentPage',
          entityId: command.key,
          before: null,
          after: summary(page),
        });
        return {
          key: command.key,
          outcome: 'created',
          schemaVersion: page.schemaVersion,
          updatedAt: page.updatedAt,
        };
      }

      if (!page) throw new VersionConflictError();
      if (page.updatedAt !== new Date(command.expectedUpdatedAt).toISOString()) {
        throw new VersionConflictError();
      }
      const before = summary(page);
      page = { ...page, draftContent: command.document, updatedAt: command.now.toISOString() };
      audits.push({
        action: 'CONTENT_DRAFT_UPDATED',
        actorId: command.actor.userId,
        actorRole: command.actor.roles[0] ?? null,
        entityType: 'ContentPage',
        entityId: command.key,
        before,
        after: summary(page),
      });
      return {
        key: command.key,
        outcome: 'updated',
        schemaVersion: page.schemaVersion,
        updatedAt: page.updatedAt,
      };
    },
  };

  return {
    repository,
    audits,
    page: () => page,
    saveCalls: () => saveCalls,
    lastCommand: () => lastCommand,
  };
}

export const NOW = new Date('2026-02-01T00:00:00.000Z');

export function saveWith(store: ReturnType<typeof fakeRepository>, role: Role = 'CONTENT_ADMIN') {
  return createContentDraftSaver({
    authorize: authorizeAs(role),
    repository: store.repository,
    now: () => NOW,
  });
}

export const CREATE_INPUT = { key: 'robotics', document: validDocument() };
export const UPDATE_INPUT = {
  key: 'robotics',
  document: validDocument(),
  expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
};
