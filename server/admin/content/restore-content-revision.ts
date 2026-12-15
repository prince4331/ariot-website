/**
 * Pure revision-restoration orchestration (CMS03-C2).
 *
 * Requires BOTH `content.write` and `content.publish`; restoration is a
 * privileged draft mutation and never publishes the restored snapshot.
 */

import { ContentWriteError, DatabaseFailureError } from './content-draft-errors';
import { isSupportedContentPageKey } from './content-page-keys';
import {
  ContentReadError,
  InvalidContentError,
  UnsupportedPageKeyError,
} from './content-read-errors';
import { restoreContentRevisionRequestSchema } from './content-state-request';
import type { RestoreDeps, RestoreResult } from './content-state-types';

export function createContentRevisionRestorer(deps: RestoreDeps) {
  return async function restoreContentRevision(rawInput: unknown): Promise<RestoreResult> {
    const actor = await deps.authorize();
    const parsed = restoreContentRevisionRequestSchema.safeParse(rawInput);
    if (!parsed.success) throw new InvalidContentError();
    if (!isSupportedContentPageKey(parsed.data.key)) throw new UnsupportedPageKeyError();

    try {
      return await deps.repository.restore({
        key: parsed.data.key,
        revision: parsed.data.revision,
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
