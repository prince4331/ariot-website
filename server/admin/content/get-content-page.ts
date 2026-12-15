/**
 * Pure admin content read orchestration (CMS03-B1).
 *
 * Order is security-critical:
 *   1. authorize (`content.read`) — before ANY store access;
 *   2. allowlist the page key;
 *   3. retrieve the smallest possible record set;
 *   4. validate stored JSON with the CMS01 schema;
 *   5. expose revision metadata only when explicitly requested.
 *
 * No mutations, no fallback content, no raw entities. Dependencies are
 * injected so production wiring and unit tests share the same code path.
 */

import { isSupportedContentPageKey } from './content-page-keys';
import {
  ContentPageNotFoundError,
  InvalidContentError,
  UnsupportedPageKeyError,
} from './content-read-errors';
import {
  validateContentDocument,
  validateOptionalContentDocument,
  validatePageStatus,
  validateSchemaVersion,
} from './content-document-validator';
import type {
  ContentPageReadDto,
  ContentReaderDeps,
  ContentRevisionMetadataDto,
  GetContentPageParams,
} from './content-read-types';

function toIso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (typeof value === 'string') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  throw new InvalidContentError();
}

function requireIso(value: unknown): string {
  const result = toIso(value);
  if (result === null) throw new InvalidContentError();
  return result;
}

export function createContentPageReader(deps: ContentReaderDeps) {
  return async function getContentPage(params: GetContentPageParams): Promise<ContentPageReadDto> {
    // 1. Gate before the repository is touched, so denied callers cannot probe
    //    existence, drafts, or revision history.
    await deps.authorize();

    // 2. Untrusted key must be an approved page identity.
    const key = params.key;
    if (!isSupportedContentPageKey(key)) throw new UnsupportedPageKeyError();

    // 3. Retrieve only the columns needed for the DTO.
    const page = await deps.repository.findPage(key);
    if (!page) throw new ContentPageNotFoundError();
    if (page.key !== key) throw new InvalidContentError();

    // 4. Validate every stored value; never substitute fallback data.
    const status = validatePageStatus(page.status);
    const schemaVersion = validateSchemaVersion(page.schemaVersion);
    const draft = validateContentDocument(page.draftContent);
    const published = validateOptionalContentDocument(page.publishedContent);
    const publishedAt = toIso(page.publishedAt);
    const updatedAt = requireIso(page.updatedAt);

    const dto: ContentPageReadDto = {
      key,
      status,
      schemaVersion,
      draft,
      published,
      publishedAt,
      updatedAt,
    };

    // 5. Revision history is opt-in and still gated by step 1.
    if (params.includeRevisions === true) {
      const revisions = await deps.repository.listRevisionMetadata(key);
      dto.revisions = revisions.map((revision): ContentRevisionMetadataDto => {
        if (!Number.isInteger(revision.revision)) throw new InvalidContentError();
        return {
          revision: revision.revision,
          publishedAt: requireIso(revision.publishedAt),
          publishedBy: revision.publishedBy ?? null,
        };
      });
    }

    return dto;
  };
}
