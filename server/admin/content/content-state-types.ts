/** Contracts for CMS03-C2 unpublish and revision restoration. */

import type { ContentActor } from './content-draft-types';

export interface UnpublishCommand {
  key: string;
  expectedUpdatedAt: string;
  actor: ContentActor;
  now: Date;
}

export interface UnpublishResult {
  key: string;
  status: 'DRAFT';
  publishedAt: null;
  schemaVersion: number;
  updatedAt: string;
}

export interface ContentUnpublishRepository {
  unpublish(command: UnpublishCommand): Promise<UnpublishResult>;
}

export interface RestoreCommand {
  key: string;
  revision: number;
  expectedUpdatedAt: string;
  actor: ContentActor;
  now: Date;
}

export interface RestoreResult {
  key: string;
  revision: number;
  status: 'DRAFT' | 'PUBLISHED';
  publishedAt: string | null;
  schemaVersion: number;
  updatedAt: string;
}

export interface ContentRevisionRestoreRepository {
  restore(command: RestoreCommand): Promise<RestoreResult>;
}

export interface UnpublishDeps {
  authorize: () => Promise<ContentActor>;
  repository: ContentUnpublishRepository;
  now?: () => Date;
}

export interface RestoreDeps {
  authorize: () => Promise<ContentActor>;
  repository: ContentRevisionRestoreRepository;
  now?: () => Date;
}
