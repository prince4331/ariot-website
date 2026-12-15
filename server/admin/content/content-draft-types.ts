/** Contracts shared by the draft-save orchestration and its repository (CMS03-B2). */

import type { RoboticsContent } from '@/lib/content/robotics-content-schema';

export interface ContentActor {
  userId: string;
  roles: string[];
}

/** Resolves the caller and enforces `content.write`; throws to deny. */
export type AuthorizeDraftFn = () => Promise<ContentActor>;

/**
 * Only draft document data can be written through this port — there is no
 * status, publishedContent, publishedAt, or revision field, so publishing is
 * structurally impossible from this service.
 */
export interface DraftSaveCommand {
  key: string;
  document: RoboticsContent;
  /** null = initial creation; a token = update of an existing row. */
  expectedUpdatedAt: string | null;
  actor: ContentActor;
  now: Date;
}

export interface DraftSaveResult {
  key: string;
  outcome: 'created' | 'updated';
  schemaVersion: number;
  updatedAt: string;
}

export interface ContentDraftRepository {
  saveDraft(command: DraftSaveCommand): Promise<DraftSaveResult>;
}

export interface ContentDraftSaverDeps {
  authorize: AuthorizeDraftFn;
  repository: ContentDraftRepository;
  now?: () => Date;
}
