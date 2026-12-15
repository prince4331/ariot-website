/**
 * Dependency-injected route cores for the CMS content API (CMS03-D1).
 *
 * Production wires the approved services (allowlisting, validation,
 * transactions, audit, and their own authorization) into these cores, plus an
 * explicit `requirePermission` preflight for mutations. Tests inject fakes that
 * model the SAME authorization gates — no bypass, no duplicate business logic,
 * and no database in unit tests.
 */

import type { NextResponse } from 'next/server';
import { InvalidContentError } from './content-read-errors';
import type { DraftSaveResult } from './content-draft-types';
import type { ContentPageReadDto, GetContentPageParams } from './content-read-types';
import { contentErrorResponse, contentJson } from './content-api-response';
import {
  assertJsonContentType,
  assertSameOriginMutation,
  draftApiBodySchema,
  parseIncludeRevisions,
  readBoundedJson,
} from './content-api-request';

export type ContentReadService = (params: GetContentPageParams) => Promise<ContentPageReadDto>;
export type DraftSaveService = (input: unknown) => Promise<DraftSaveResult>;

/**
 * Authorization is a REQUIRED preflight — never optional. Production injects
 * `requirePermission(content.write)`; tests inject an equivalent gate. The
 * service keeps its own authorization as defense in depth.
 */
export interface DraftApiDeps {
  authorize: () => Promise<void>;
  save: DraftSaveService;
}

/** GET /api/admin/content/[key] — returns the validated read DTO unchanged. */
export function createGetContentApi(read: ContentReadService) {
  return async function getContent(key: string, request: Request): Promise<NextResponse> {
    try {
      const includeRevisions = parseIncludeRevisions(request);
      const dto = await read({ key, includeRevisions });
      // The DTO is deliberately narrow: no raw entity, revision content, actor,
      // or auth internals. It is returned as-is, never re-shaped in the route.
      return contentJson(dto, 200);
    } catch (error) {
      return contentErrorResponse(error);
    }
  };
}

/** PUT /api/admin/content/[key]/draft — saves a draft only. */
export function createSaveContentDraftApi(deps: DraftApiDeps) {
  return async function saveDraft(key: string, request: Request): Promise<NextResponse> {
    try {
      // Preflight BEFORE reading or parsing any bytes: denied callers never
      // cause body consumption and never reach persistence.
      await deps.authorize();
      assertSameOriginMutation(request);
      assertJsonContentType(request);
      const body = await readBoundedJson(request);
      const parsed = draftApiBodySchema.safeParse(body);
      if (!parsed.success) throw new InvalidContentError();
      // Route key wins unconditionally; the strict schema has no `key` field.
      const result = await deps.save({ ...parsed.data, key });
      return contentJson({ ok: true, ...result }, 200);
    } catch (error) {
      return contentErrorResponse(error);
    }
  };
}
