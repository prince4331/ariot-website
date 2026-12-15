/**
 * Dependency-injected route cores for CMS publication lifecycle mutations
 * (CMS03-D2): publish, unpublish, and historical revision restoration.
 *
 * Production wires the approved services (`publishContentPage`,
 * `unpublishContentPage`, `restoreContentRevision`) plus a mandatory
 * `authorize` preflight that runs BEFORE any body bytes are consumed; each
 * service re-authorizes internally as defense in depth. Tests inject fakes
 * modelling the SAME gates — no bypass and no lifecycle logic in routes.
 *
 * Cache contract: every response is `private, no-store`. No public cache
 * invalidation happens here because the public CMS renderer is not connected
 * yet. When it is integrated (CMS04+), a post-commit revalidation MUST be
 * added after the service transaction succeeds — never before, and never on
 * failure paths.
 */

import type { NextResponse } from 'next/server';
import type { z } from 'zod';
import { InvalidContentError, UnsupportedPageKeyError } from './content-read-errors';
import { isSupportedContentPageKey } from './content-page-keys';
import { contentErrorResponse, contentJson } from './content-api-response';
import {
  assertJsonContentType,
  assertSameOriginMutation,
  MAX_LIFECYCLE_BODY_BYTES,
  readBoundedJson,
} from './content-api-request';
import type { PublishResult } from './content-publish-types';
import type { RestoreResult, UnpublishResult } from './content-state-types';
import {
  publishApiBodySchema,
  restoreApiBodySchema,
  unpublishApiBodySchema,
} from './content-lifecycle-request';

export interface PublishApiDeps {
  authorize: () => Promise<void>;
  publish: (input: unknown) => Promise<PublishResult>;
  onCommitted?: (key: string) => void | Promise<void>;
}

export interface UnpublishApiDeps {
  authorize: () => Promise<void>;
  unpublish: (input: unknown) => Promise<UnpublishResult>;
  onCommitted?: (key: string) => void | Promise<void>;
}

export interface RestoreApiDeps {
  authorize: () => Promise<void>;
  restore: (input: unknown) => Promise<RestoreResult>;
}

async function handleLifecycle<T extends object>(
  key: string,
  request: Request,
  authorize: () => Promise<void>,
  parse: (body: unknown) => T,
  service: (input: unknown) => Promise<object>,
  onCommitted?: (key: string) => void | Promise<void>,
): Promise<NextResponse> {
  try {
    await authorize();
    assertSameOriginMutation(request);
    assertJsonContentType(request);
    const body = await readBoundedJson(request, MAX_LIFECYCLE_BODY_BYTES);
    // Route key wins unconditionally; strict schemas reject body key/content.
    const result = await service({ ...parse(body), key });
    let cacheRevalidationWarning = false;
    if (onCommitted) {
      try {
        await onCommitted(key);
      } catch {
        try {
          await onCommitted(key);
        } catch {
          cacheRevalidationWarning = true;
          console.warn('[content] post-commit cache revalidation failed', { key });
        }
      }
    }
    return contentJson(
      cacheRevalidationWarning
        ? { ok: true, ...result, cacheRevalidationWarning: true }
        : { ok: true, ...result },
      200,
    );
  } catch (error) {
    return contentErrorResponse(error);
  }
}

function strictParser<S extends z.ZodTypeAny>(schema: S): (body: unknown) => z.infer<S> {
  return (body) => {
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new InvalidContentError();
    return parsed.data;
  };
}

/** POST /api/admin/content/[key]/publish — publishes the stored draft only. */
export function createPublishContentApi(deps: PublishApiDeps) {
  return (key: string, request: Request): Promise<NextResponse> =>
    handleLifecycle(
      key,
      request,
      deps.authorize,
      strictParser(publishApiBodySchema),
      deps.publish,
      deps.onCommitted,
    );
}

/** POST /api/admin/content/[key]/unpublish — preserves draft and history. */
export function createUnpublishContentApi(deps: UnpublishApiDeps) {
  return (key: string, request: Request): Promise<NextResponse> =>
    handleLifecycle(
      key,
      request,
      deps.authorize,
      strictParser(unpublishApiBodySchema),
      deps.unpublish,
      deps.onCommitted,
    );
}

/** POST /api/admin/content/[key]/restore — restores into draft only. */
export function createRestoreContentApi(deps: RestoreApiDeps) {
  return (key: string, request: Request): Promise<NextResponse> =>
    handleLifecycle(key, request, deps.authorize, strictParser(restoreApiBodySchema), deps.restore);
}

/** POST /api/admin/content/[key]/revalidate — explicit post-commit cache recovery. */
export function createRevalidateContentApi(deps: {
  authorize: () => Promise<void>;
  revalidate: (key: string) => void | Promise<void>;
}) {
  return async (key: string, request: Request): Promise<NextResponse> => {
    try {
      await deps.authorize();
      assertSameOriginMutation(request);
      if (!isSupportedContentPageKey(key)) throw new UnsupportedPageKeyError();
      await deps.revalidate(key);
      return contentJson({ ok: true, key }, 200);
    } catch (error) {
      return contentErrorResponse(error);
    }
  };
}
