/**
 * Pure publishing orchestration (CMS03-C1).
 *
 * `content.publish` is checked before any store access and is never inferred
 * from `content.write`. The request carries only a page key and a concurrency
 * token; the saved server-side draft is what gets published.
 */

import { ContentWriteError } from './content-draft-errors';
import { DatabaseFailureError } from './content-draft-errors';
import { isSupportedContentPageKey } from './content-page-keys';
import { publishContentRequestSchema } from './content-publish-request';
import type { ContentPublisherDeps, PublishResult } from './content-publish-types';
import {
  ContentReadError,
  InvalidContentError,
  UnsupportedPageKeyError,
} from './content-read-errors';

export function createContentPublisher(deps: ContentPublisherDeps) {
  return async function publishContentPage(rawInput: unknown): Promise<PublishResult> {
    // 1. Authorize first — denied callers never touch the content store.
    const actor = await deps.authorize();

    // 2. Strict request: unknown fields are rejected.
    const parsed = publishContentRequestSchema.safeParse(rawInput);
    if (!parsed.success) throw new InvalidContentError();
    if (!isSupportedContentPageKey(parsed.data.key)) throw new UnsupportedPageKeyError();

    try {
      return await deps.repository.publish({
        key: parsed.data.key,
        expectedUpdatedAt: parsed.data.expectedUpdatedAt,
        actor,
        now: (deps.now ?? (() => new Date()))(),
      });
    } catch (error) {
      if (error instanceof ContentWriteError || error instanceof ContentReadError) throw error;
      throw new DatabaseFailureError();
    }
  };
}
