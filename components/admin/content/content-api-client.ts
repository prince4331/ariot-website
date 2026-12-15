/**
 * Typed client for the approved CMS content API (CMS04-C).
 *
 * Same-origin session requests only; no actor/permission claims, no direct
 * persistence, and NO automatic retry of mutations. Every success payload
 * is shape-validated (documents via the CMS01 schema, which also yields the
 * canonical normalized form) before editor state may consume it. Failures
 * preserve the server's stable error code/message; raw bodies never leak.
 */

import { roboticsContentSchema, type RoboticsContent } from '@/lib/content/robotics-content-schema';
import type { ContentPageReadDto } from '@/server/admin/content/content-read-types';

export class ContentApiClientError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'ContentApiClientError';
    this.code = code;
    this.status = status;
  }
}

export interface DraftSaveApiResult {
  key: string;
  outcome: 'created' | 'updated';
  schemaVersion: number;
  updatedAt: string;
}

export interface PublishApiResult {
  key: string;
  status: 'PUBLISHED';
  schemaVersion: number;
  publishedAt: string;
  revision: number;
  updatedAt: string;
  cacheRevalidationWarning?: boolean;
}

export interface UnpublishApiResult {
  key: string;
  status: 'DRAFT';
  publishedAt: null;
  schemaVersion: number;
  updatedAt: string;
  cacheRevalidationWarning?: boolean;
}

export interface RestoreApiResult {
  key: string;
  revision: number;
  status: 'DRAFT' | 'PUBLISHED';
  publishedAt: string | null;
  schemaVersion: number;
  updatedAt: string;
}

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

const MALFORMED = 'CONTENT_MALFORMED_RESPONSE';

function malformed(): ContentApiClientError {
  return new ContentApiClientError(MALFORMED, 'The server response was not understood.', 502);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function reqString(obj: Record<string, unknown>, field: string): string {
  const value = obj[field];
  if (typeof value !== 'string' || value.length === 0) throw malformed();
  return value;
}

function reqNumber(obj: Record<string, unknown>, field: string): number {
  const value = obj[field];
  if (typeof value !== 'number' || !Number.isFinite(value)) throw malformed();
  return value;
}

function parseDraftResult(data: unknown): DraftSaveApiResult {
  if (!isRecord(data) || data.ok !== true) throw malformed();
  const outcome = data.outcome;
  if (outcome !== 'created' && outcome !== 'updated') throw malformed();
  return {
    key: reqString(data, 'key'),
    outcome,
    schemaVersion: reqNumber(data, 'schemaVersion'),
    updatedAt: reqString(data, 'updatedAt'),
  };
}

function parsePublishResult(data: unknown): PublishApiResult {
  if (!isRecord(data) || data.ok !== true || data.status !== 'PUBLISHED') throw malformed();
  return {
    key: reqString(data, 'key'),
    status: 'PUBLISHED',
    schemaVersion: reqNumber(data, 'schemaVersion'),
    publishedAt: reqString(data, 'publishedAt'),
    revision: reqNumber(data, 'revision'),
    updatedAt: reqString(data, 'updatedAt'),
    ...(data.cacheRevalidationWarning === true ? { cacheRevalidationWarning: true } : {}),
  };
}

function parseUnpublishResult(data: unknown): UnpublishApiResult {
  if (!isRecord(data) || data.ok !== true || data.status !== 'DRAFT') throw malformed();
  if (data.publishedAt !== null) throw malformed();
  return {
    key: reqString(data, 'key'),
    status: 'DRAFT',
    publishedAt: null,
    schemaVersion: reqNumber(data, 'schemaVersion'),
    updatedAt: reqString(data, 'updatedAt'),
    ...(data.cacheRevalidationWarning === true ? { cacheRevalidationWarning: true } : {}),
  };
}

function parseRestoreResult(data: unknown): RestoreApiResult {
  if (!isRecord(data) || data.ok !== true) throw malformed();
  if (data.status !== 'DRAFT' && data.status !== 'PUBLISHED') throw malformed();
  const publishedAt = data.publishedAt;
  if (publishedAt !== null && typeof publishedAt !== 'string') throw malformed();
  return {
    key: reqString(data, 'key'),
    revision: reqNumber(data, 'revision'),
    status: data.status,
    publishedAt: publishedAt as string | null,
    schemaVersion: reqNumber(data, 'schemaVersion'),
    updatedAt: reqString(data, 'updatedAt'),
  };
}

function parseDocument(value: unknown): RoboticsContent {
  const parsed = roboticsContentSchema.safeParse(value);
  if (!parsed.success) throw malformed();
  return parsed.data;
}

function parseReadDto(data: unknown): ContentPageReadDto {
  if (!isRecord(data)) throw malformed();
  const status = data.status;
  if (status !== 'DRAFT' && status !== 'PUBLISHED' && status !== 'ARCHIVED') {
    throw malformed();
  }
  const key = reqString(data, 'key');
  if (key !== 'robotics') throw malformed();
  const publishedAt = data.publishedAt;
  if (publishedAt !== null && typeof publishedAt !== 'string') throw malformed();
  const dto: ContentPageReadDto = {
    key,
    status,
    schemaVersion: reqNumber(data, 'schemaVersion'),
    draft: parseDocument(data.draft),
    published: data.published === null ? null : parseDocument(data.published),
    publishedAt: publishedAt as string | null,
    updatedAt: reqString(data, 'updatedAt'),
  };
  if (data.revisions !== undefined) {
    if (!Array.isArray(data.revisions)) throw malformed();
    dto.revisions = data.revisions.map((rev) => {
      if (!isRecord(rev)) throw malformed();
      const publishedBy = rev.publishedBy;
      if (publishedBy !== null && typeof publishedBy !== 'string') throw malformed();
      return {
        revision: reqNumber(rev, 'revision'),
        publishedAt: reqString(rev, 'publishedAt'),
        publishedBy: publishedBy as string | null,
      };
    });
  }
  return dto;
}

export interface ContentApiClient {
  getContent: (key: string, includeRevisions?: boolean) => Promise<ContentPageReadDto>;
  saveDraft: (
    key: string,
    document: RoboticsContent,
    expectedUpdatedAt: string,
  ) => Promise<DraftSaveApiResult>;
  publish: (key: string, expectedUpdatedAt: string) => Promise<PublishApiResult>;
  unpublish: (key: string, expectedUpdatedAt: string) => Promise<UnpublishApiResult>;
  restore: (key: string, revision: number, expectedUpdatedAt: string) => Promise<RestoreApiResult>;
  revalidate?: (key: string) => Promise<{ ok: true; key: string }>;
}

export function createContentApiClient(fetchFn: FetchFn = (input, init) => fetch(input, init)) {
  async function requestJson(path: string, init: RequestInit): Promise<unknown> {
    let response: Response;
    try {
      response = await fetchFn(path, {
        ...init,
        credentials: 'same-origin',
        headers: { Accept: 'application/json', ...(init.headers ?? {}) },
      });
    } catch {
      throw new ContentApiClientError(
        'CONTENT_NETWORK_ERROR',
        'Could not reach the server. Your local edits are preserved.',
        0,
      );
    }
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw malformed();
    }
    if (!response.ok) {
      const code =
        isRecord(data) && typeof data.code === 'string' ? data.code : 'CONTENT_HTTP_ERROR';
      const message =
        isRecord(data) && typeof data.message === 'string' ? data.message : 'The request failed.';
      throw new ContentApiClientError(code, message, response.status);
    }
    return data;
  }

  const jsonInit = (method: string, body: unknown): RequestInit => ({
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const base = (key: string) => `/api/admin/content/${encodeURIComponent(key)}`;

  const client: ContentApiClient = {
    async getContent(key, includeRevisions = false) {
      const query = includeRevisions ? '?includeRevisions=true' : '';
      return parseReadDto(await requestJson(`${base(key)}${query}`, { method: 'GET' }));
    },
    async saveDraft(key, document, expectedUpdatedAt) {
      return parseDraftResult(
        await requestJson(`${base(key)}/draft`, jsonInit('PUT', { document, expectedUpdatedAt })),
      );
    },
    async publish(key, expectedUpdatedAt) {
      return parsePublishResult(
        await requestJson(`${base(key)}/publish`, jsonInit('POST', { expectedUpdatedAt })),
      );
    },
    async unpublish(key, expectedUpdatedAt) {
      return parseUnpublishResult(
        await requestJson(`${base(key)}/unpublish`, jsonInit('POST', { expectedUpdatedAt })),
      );
    },
    async restore(key, revision, expectedUpdatedAt) {
      return parseRestoreResult(
        await requestJson(
          `${base(key)}/restore`,
          jsonInit('POST', { revision, expectedUpdatedAt }),
        ),
      );
    },
    async revalidate(key) {
      const data = await requestJson(`${base(key)}/revalidate`, { method: 'POST' });
      if (!isRecord(data) || data.ok !== true) throw malformed();
      return { ok: true, key: reqString(data, 'key') };
    },
  };
  return client;
}

export const contentApiClient: ContentApiClient = createContentApiClient();
