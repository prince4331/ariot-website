/**
 * Admin content page loader (CMS04-A) — pure DI factory.
 *
 * Order is security-critical: resolve permissions with `content.read`
 * BEFORE any page lookup, then allowlist the key, then read through the
 * approved `getContentPage` service (which re-authorizes). A missing
 * ContentPage row is a distinct `not_found` state — never conflated with an
 * unavailable store. This loader never mutates and never creates pages.
 * Tests import this factory directly so no DB client is initialized.
 */

import { AuthenticationError, AuthorizationError } from '@/server/auth/errors';
import { isSupportedContentPageKey } from './content-page-keys';
import {
  ContentPageNotFoundError,
  ContentStoreUnavailableError,
  InvalidContentError,
  UnsupportedPageKeyError,
} from './content-read-errors';
import type { ContentPageReadDto } from './content-read-types';

export type AdminContentLoadResult =
  | { kind: 'ready'; dto: ContentPageReadDto; permissions: readonly string[] }
  | { kind: 'unauthenticated' }
  | { kind: 'unauthorized' }
  | { kind: 'unsupported' }
  | { kind: 'not_found' }
  | { kind: 'unavailable' }
  | { kind: 'invalid' }
  | { kind: 'error' };

export interface AdminContentLoaderDeps {
  /** Resolves server permissions, throwing Auth* errors when denied. */
  authorize: () => Promise<readonly string[]>;
  /** Approved read service; re-authorizes server-side. */
  read: (params: { key: string }) => Promise<ContentPageReadDto>;
}

export function createAdminContentPageLoader(deps: AdminContentLoaderDeps) {
  return async function loadAdminContentPage(key: string): Promise<AdminContentLoadResult> {
    let permissions: readonly string[];
    try {
      permissions = await deps.authorize();
    } catch (error) {
      if (error instanceof AuthenticationError) return { kind: 'unauthenticated' };
      if (error instanceof AuthorizationError) return { kind: 'unauthorized' };
      return { kind: 'error' };
    }

    if (!isSupportedContentPageKey(key)) return { kind: 'unsupported' };

    try {
      const dto = await deps.read({ key });
      return { kind: 'ready', dto, permissions };
    } catch (error) {
      if (error instanceof AuthenticationError) return { kind: 'unauthenticated' };
      if (error instanceof AuthorizationError) return { kind: 'unauthorized' };
      if (error instanceof UnsupportedPageKeyError) return { kind: 'unsupported' };
      if (error instanceof ContentPageNotFoundError) return { kind: 'not_found' };
      if (error instanceof ContentStoreUnavailableError) return { kind: 'unavailable' };
      if (error instanceof InvalidContentError) return { kind: 'invalid' };
      return { kind: 'error' };
    }
  };
}
