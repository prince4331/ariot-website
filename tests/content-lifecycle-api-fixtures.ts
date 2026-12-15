/** Shared fakes for CMS03-D2 mocked lifecycle API tests (no DB/HTTP). */

import { strict as assert } from 'node:assert';
import { AuthenticationError, AuthorizationError } from '@/server/auth/errors';
import {
  PERMISSIONS,
  ROLE_PERMISSION_SETS,
  hasAllPermissions,
} from '@/server/auth/permission-catalog';
import {
  createPublishContentApi,
  createRestoreContentApi,
  createUnpublishContentApi,
} from '@/server/admin/content/content-lifecycle-handlers';

export const BASE = 'https://admin.ariottech.com/api/admin/content/robotics';
export const ADMIN_ORIGIN = 'https://admin.ariottech.com';
export const TOKEN = '2026-01-01T00:00:00.000Z';
export const NEXT = '2026-02-01T00:00:00.000Z';
export type Role = keyof typeof ROLE_PERMISSION_SETS;

export const allow = async (): Promise<void> => undefined;
export const denyAuth = async (): Promise<void> => {
  throw new AuthenticationError();
};

export function roleGrant(role: Role | null): readonly string[] | null {
  return role ? ROLE_PERMISSION_SETS[role] : null;
}

export function assertNoStore(response: Response): void {
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
}

export async function json(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

export function lifecycleRequest(
  suffix: string,
  body: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request(`${BASE}/${suffix}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ADMIN_ORIGIN, ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

export function instrumentBody(request: Request): () => number {
  const body = request.body;
  let accesses = 0;
  Object.defineProperty(request, 'body', {
    configurable: true,
    get() {
      accesses += 1;
      return body;
    },
  });
  return () => accesses;
}

interface FactoryOpts {
  granted?: readonly string[] | null;
  authorize?: () => Promise<void>;
  failure?: unknown;
}

function gate(granted: readonly string[] | null, required: readonly string[]) {
  return async (): Promise<void> => {
    if (!granted) throw new AuthenticationError();
    if (!hasAllPermissions(granted, required)) throw new AuthorizationError();
  };
}

function serviceGate(granted: readonly string[] | null, required: readonly string[]) {
  if (!granted) throw new AuthenticationError();
  if (!hasAllPermissions(granted, required)) throw new AuthorizationError();
}

export function makePublish(opts: FactoryOpts = {}) {
  const granted = opts.granted === undefined ? ['*'] : opts.granted;
  const required = [PERMISSIONS.content.publish];
  const calls: unknown[] = [];
  const handler = createPublishContentApi({
    authorize: opts.authorize ?? gate(granted, required),
    publish: async (input) => {
      serviceGate(granted, required);
      calls.push(input);
      if (opts.failure) throw opts.failure;
      return {
        key: 'robotics',
        status: 'PUBLISHED' as const,
        schemaVersion: 1,
        publishedAt: TOKEN,
        revision: 3,
        updatedAt: NEXT,
      };
    },
  });
  return { handler, calls };
}

export function makeUnpublish(opts: FactoryOpts = {}) {
  const granted = opts.granted === undefined ? ['*'] : opts.granted;
  const required = [PERMISSIONS.content.publish];
  const calls: unknown[] = [];
  const handler = createUnpublishContentApi({
    authorize: opts.authorize ?? gate(granted, required),
    unpublish: async (input) => {
      serviceGate(granted, required);
      calls.push(input);
      if (opts.failure) throw opts.failure;
      return {
        key: 'robotics',
        status: 'DRAFT' as const,
        publishedAt: null,
        schemaVersion: 1,
        updatedAt: NEXT,
      };
    },
  });
  return { handler, calls };
}

export function makeRestore(opts: FactoryOpts = {}) {
  const granted = opts.granted === undefined ? ['*'] : opts.granted;
  const required = [PERMISSIONS.content.write, PERMISSIONS.content.publish];
  const calls: unknown[] = [];
  const handler = createRestoreContentApi({
    authorize: opts.authorize ?? gate(granted, required),
    restore: async (input) => {
      serviceGate(granted, required);
      calls.push(input);
      if (opts.failure) throw opts.failure;
      return {
        key: 'robotics',
        revision: (input as { revision: number }).revision,
        status: 'PUBLISHED' as const,
        publishedAt: TOKEN,
        schemaVersion: 1,
        updatedAt: NEXT,
      };
    },
  });
  return { handler, calls };
}
