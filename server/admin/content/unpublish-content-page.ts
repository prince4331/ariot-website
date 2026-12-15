/**
 * Pure unpublish orchestration (CMS03-C2). Requires `content.publish` before
 * any store access; the request carries only a page key and concurrency token.
 */

import { ContentWriteError, DatabaseFailureError } from './content-draft-errors';
import { isSupportedContentPageKey } from './content-page-keys';
import {
  ContentReadError,
  InvalidContentError,
  UnsupportedPageKeyError,
} from './content-read-errors';
import { unpublishContentRequestSchema } from './content-state-request';
import type { UnpublishDeps, UnpublishResult } from './content-state-types';

export function createContentUnpublisher(deps: UnpublishDeps) {
  return async function unpublishContentPage(rawInput: unknown): Promise<UnpublishResult> {
    const actor = await deps.authorize();
    const parsed = unpublishContentRequestSchema.safeParse(rawInput);
    if (!parsed.success) throw new InvalidContentError();
    if (!isSupportedContentPageKey(parsed.data.key)) throw new UnsupportedPageKeyError();

    try {
      return await deps.repository.unpublish({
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
