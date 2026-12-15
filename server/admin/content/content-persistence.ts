/**
 * Shared persistence helpers for CMS content mutations (CMS03-B2-R/C1).
 *
 * Keeps Prisma error translation and concurrency-token advancement in one
 * place so draft saves and publishing behave identically.
 */

import { DatabaseFailureError, VersionConflictError } from './content-draft-errors';
import {
  ContentPageNotFoundError,
  ContentStoreUnavailableError,
  InvalidContentError,
} from './content-read-errors';

/**
 * Prisma 7 wraps raw SQL failures in PrismaClientKnownRequestError:
 * code/meta carry the PostgreSQL state (P2010 + meta.code 42P01); P2034 means
 * serialization/deadlock. Direct pg errors expose a SQLSTATE string — letters
 * are legal (`42P01`, `40P01`), so five numeric digits is NOT sufficient.
 * Known Prisma codes are checked before the generic SQLSTATE pattern.
 * Walk `cause` for additional wrapping layers.
 */
const SQLSTATE = /^[0-9A-Z]{5}$/;

export function postgresCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current != null; depth += 1) {
    const candidate = current as {
      code?: unknown;
      meta?: Record<string, unknown>;
      cause?: unknown;
    };
    if (typeof candidate.code === 'string') {
      const code = candidate.code;
      if (code === 'P2021') return '42P01';
      if (code === 'P2010' || code === 'P2034') {
        const metaCode = candidate.meta?.code;
        if (typeof metaCode === 'string' && SQLSTATE.test(metaCode)) return metaCode;
        if (code === 'P2034') return '40001';
      } else if (SQLSTATE.test(code)) {
        return code;
      }
    }
    current = candidate.cause;
  }
  return undefined;
}

export function translatePersistenceFailure(error: unknown): never {
  if (
    error instanceof VersionConflictError ||
    error instanceof ContentPageNotFoundError ||
    error instanceof ContentStoreUnavailableError ||
    error instanceof InvalidContentError
  ) {
    throw error;
  }
  // Publish-specific typed errors extend ContentWriteError; rethrow them.
  if (error instanceof Error && error.name.endsWith('Error') && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && code.startsWith('CONTENT_')) throw error;
  }
  const code = postgresCode(error);
  if (code === '42P01') throw new ContentStoreUnavailableError();
  // Unique violations here mean a page key or (pageId, revision) race was lost.
  if (code === '40001' || code === '40P01' || code === '23505') throw new VersionConflictError();
  throw new DatabaseFailureError();
}

/** Strictly advance the token despite same-ms timing or a backward clock. */
export function nextRevisionToken(current: Date, now: Date): Date {
  return new Date(Math.max(now.getTime(), current.getTime() + 1));
}

const ROLE_KEYS: readonly string[] = [
  'SUPER_ADMIN',
  'CONTENT_ADMIN',
  'SUPPORT_ADMIN',
  'SALES_ADMIN',
];

/** Stable RoleKey for AuditLog, or null when the actor has no known role. */
export function resolveActorRole(roles: readonly string[]): string | null {
  return roles.find((role) => ROLE_KEYS.includes(role)) ?? null;
}
