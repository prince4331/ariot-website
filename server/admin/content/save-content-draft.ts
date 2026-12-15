/**
 * Pure admin draft-save orchestration (CMS03-B2).
 *
 * Flow: authorize (`content.write`) -> strict request validation -> page-key
 * allowlist -> transactional repository. Authorization happens before any DB
 * access; unknown fields and malformed tokens fail at the request boundary.
 * No publishing, unpublishing, or revision work exists in this service.
 */

import { ContentWriteError, DatabaseFailureError } from './content-draft-errors';
import { saveContentDraftRequestSchema } from './content-draft-request';
import { isSupportedContentPageKey } from './content-page-keys';
import {
  ContentReadError,
  InvalidContentError,
  UnsupportedPageKeyError,
} from './content-read-errors';
import type { ContentDraftSaverDeps, DraftSaveResult } from './content-draft-types';

export function createContentDraftSaver(deps: ContentDraftSaverDeps) {
  return async function saveContentDraft(rawInput: unknown): Promise<DraftSaveResult> {
    // 1. Gate first: denied callers never reach validation or the database.
    const actor = await deps.authorize();

    // 2. Strict CMS01-backed request validation (unknown fields rejected).
    const parsed = saveContentDraftRequestSchema.safeParse(rawInput);
    if (!parsed.success) throw new InvalidContentError();

    // 3. Only the allowlisted page identity is addressable.
    if (!isSupportedContentPageKey(parsed.data.key)) throw new UnsupportedPageKeyError();

    // 4. Delegate to the transactional repository; sanitize unexpected failures.
    try {
      return await deps.repository.saveDraft({
        key: parsed.data.key,
        document: parsed.data.document,
        expectedUpdatedAt: parsed.data.expectedUpdatedAt ?? null,
        actor,
        now: (deps.now ?? (() => new Date()))(),
      });
    } catch (error) {
      if (error instanceof ContentWriteError || error instanceof ContentReadError) throw error;
      throw new DatabaseFailureError();
    }
  };
}
