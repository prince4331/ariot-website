/**
 * Strict API body contracts for CMS lifecycle mutations (CMS03-D2).
 *
 * API bodies deliberately exclude `key` (the route parameter is authoritative)
 * and every publication field. The service schemas (`publishContentPage`,
 * `unpublishContentPage`, `restoreContentRevision`) re-validate the merged
 * `{ ...body, key }` input as defense in depth.
 */

import { z } from 'zod';
import { concurrencyTokenSchema } from './content-draft-request';

/** PostgreSQL INTEGER upper bound for revision numbers. */
export const MAX_REVISION_NUMBER = 2_147_483_647;

const revisionSchema = z
  .number()
  .int('Revision must be an integer.')
  .positive('Revision must be a positive integer.')
  .max(MAX_REVISION_NUMBER, 'Revision is out of range.');

export const publishApiBodySchema = z.strictObject({
  expectedUpdatedAt: concurrencyTokenSchema,
});

export const unpublishApiBodySchema = z.strictObject({
  expectedUpdatedAt: concurrencyTokenSchema,
});

export const restoreApiBodySchema = z.strictObject({
  revision: revisionSchema,
  expectedUpdatedAt: concurrencyTokenSchema,
});

export type PublishApiBody = z.infer<typeof publishApiBodySchema>;
export type UnpublishApiBody = z.infer<typeof unpublishApiBodySchema>;
export type RestoreApiBody = z.infer<typeof restoreApiBodySchema>;
