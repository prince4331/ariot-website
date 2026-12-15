/** Strict publishing request boundary (CMS03-C1). */

import { z } from 'zod';
import { concurrencyTokenSchema } from './content-draft-request';

/**
 * Only the page key and concurrency token are accepted. No document,
 * publishedContent, status, revision number, actor, or timestamp is accepted
 * from the client — the saved server-side draft is published as-is.
 */
export const publishContentRequestSchema = z.strictObject({
  key: z.string().min(1, 'Page key is required.'),
  expectedUpdatedAt: concurrencyTokenSchema,
});

export type PublishContentRequest = z.infer<typeof publishContentRequestSchema>;
