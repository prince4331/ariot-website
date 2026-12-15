/** Request boundary for admin content draft saves (CMS03-B2). */

import { z } from 'zod';
import { roboticsContentSchema } from '@/lib/content/robotics-content-schema';

/**
 * Strict ISO-8601 timestamp with an explicit timezone. Used as the optimistic
 * concurrency token; malformed tokens are rejected at the request boundary.
 */
export const concurrencyTokenSchema = z
  .string()
  .min(1, 'Concurrency token is required.')
  .refine(
    (value) =>
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) &&
      !Number.isNaN(new Date(value).getTime()),
    'Malformed concurrency token.',
  );

/**
 * `expectedUpdatedAt` is required for updates; `null`/omitted requests a
 * creation only. The CMS01 schema is reused verbatim — no duplicate validation.
 */
export const saveContentDraftRequestSchema = z.strictObject({
  key: z.string().min(1, 'Page key is required.'),
  document: roboticsContentSchema,
  expectedUpdatedAt: concurrencyTokenSchema.nullable().optional(),
});

export type SaveContentDraftRequest = z.infer<typeof saveContentDraftRequestSchema>;
