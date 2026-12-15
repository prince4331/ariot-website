/** Shared contracts for the admin content read service (CMS03-B1). */

import type { RoboticsContent } from '@/lib/content/robotics-content-schema';
import type { ContentPageKey } from './content-page-keys';

export type ContentPageStatusValue = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

/** Deliberately narrow — no raw Prisma entity or revision content is exposed. */
export interface ContentRevisionMetadataDto {
  revision: number;
  publishedAt: string;
  publishedBy: string | null;
}

/** The only shape returned by the admin content read service. */
export interface ContentPageReadDto {
  key: ContentPageKey;
  status: ContentPageStatusValue;
  schemaVersion: number;
  draft: RoboticsContent;
  published: RoboticsContent | null;
  publishedAt: string | null;
  updatedAt: string;
  /** Absent unless the caller explicitly requested revision metadata. */
  revisions?: ContentRevisionMetadataDto[];
}

/** Minimal row shape read from the store; never returned to callers. */
export interface ContentPageRecord {
  key: string;
  status: string;
  schemaVersion: number;
  draftContent: unknown;
  publishedContent: unknown;
  publishedAt: Date | null;
  updatedAt: Date;
}

export interface ContentRevisionRecord {
  revision: number;
  publishedAt: Date;
  publishedBy: string | null;
}

/** Resolves the caller and enforces `content.read`; throws to deny. */
export type AuthorizeFn = () => Promise<void>;

export interface ContentPageRepository {
  findPage(key: ContentPageKey): Promise<ContentPageRecord | null>;
  listRevisionMetadata(key: ContentPageKey): Promise<ContentRevisionRecord[]>;
}

export interface ContentReaderDeps {
  authorize: AuthorizeFn;
  repository: ContentPageRepository;
}

export interface GetContentPageParams {
  /** Untrusted input — validated against the page-key allowlist. */
  key: string;
  /** Revision history is opt-in and only exposed after authorization. */
  includeRevisions?: boolean;
}
