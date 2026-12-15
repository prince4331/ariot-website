/** Strict request contracts for unpublish and revision restoration (CMS03-C2). */

import { z } from 'zod';
import { concurrencyTokenSchema } from './content-draft-request';

/** No content, status, timestamp, actor, or revision payload is accepted. */
export const unpublishContentRequestSchema = z.strictObject({
  key: z.string().min(1, 'Page key is required.'),
  expectedUpdatedAt: concurrencyTokenSchema,
});

export const restoreContentRevisionRequestSchema = z.strictObject({
  key: z.string().min(1, 'Page key is required.'),
  revision: z.number().int().positive('Revision must be a positive integer.'),
  expectedUpdatedAt: concurrencyTokenSchema,
});

export type UnpublishContentRequest = z.infer<typeof unpublishContentRequestSchema>;
export type RestoreContentRevisionRequest = z.infer<typeof restoreContentRevisionRequestSchema>;
