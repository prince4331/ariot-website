/** Contracts for the CMS03-C1 publishing service and repository. */

import type { RoboticsContent } from '@/lib/content/robotics-content-schema';
import type { DraftTxClient } from './content-draft-repository';
import type { ContentActor } from './content-draft-types';
import type { PublishMediaTx } from './content-media-validator';

export interface PublishTxClient extends DraftTxClient, PublishMediaTx {}

export interface PublishStore {
  $transaction<T>(fn: (tx: PublishTxClient) => PromiseLike<T> | T): Promise<T>;
}

export type ValidatePublishMediaFn = (
  tx: PublishTxClient,
  document: RoboticsContent,
) => Promise<void>;

export interface PublishCommand {
  key: string;
  expectedUpdatedAt: string;
  actor: ContentActor;
  now: Date;
}

export interface PublishResult {
  key: string;
  status: 'PUBLISHED';
  schemaVersion: number;
  publishedAt: string;
  revision: number;
  updatedAt: string;
}

export interface ContentPublishRepository {
  publish(command: PublishCommand): Promise<PublishResult>;
}

export interface ContentPublisherDeps {
  authorize: () => Promise<ContentActor>;
  repository: ContentPublishRepository;
  now?: () => Date;
}
