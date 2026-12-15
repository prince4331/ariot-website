import { z } from 'zod';
import {
  contentMediaSchema,
  contentText,
  ctaHrefSchema,
  stableKeySchema,
} from './content-validation-primitives.ts';

export {
  ctaHrefSchema,
  contentMediaSchema,
  type ContentMedia,
} from './content-validation-primitives.ts';

/**
 * CleanBot / robotics marketing content document — schema version 1.
 *
 * Shared validation boundary for content that will later live in the CMS
 * (`ContentPage.draftContent` / `publishedContent`) and render on
 * `app/(marketing)/robotics/page.tsx`. Framework-agnostic: no Prisma, React,
 * or icon components.
 *
 * Rules (CB02-D2B, D-057): plain text only (raw HTML rejected), feature
 * status is an enum, icons are stable keys mapped in code, CTAs are internal
 * only, images are static `/media` paths or MediaAsset references with
 * required meaningful alt text, and every array/string is bounded.
 *
 * This file defines validation only — no product copy, specs, or claims.
 * Reusable primitives live in `content-validation-primitives.ts` and are
 * re-exported here so existing consumers keep the same public API.
 */

export const ROBOTICS_CONTENT_SCHEMA_VERSION = 1;

/** Lifecycle status for a capability, specification, or milestone. */
export const FEATURE_STATUSES = [
  'IMPLEMENTED',
  'IN_DEVELOPMENT',
  'PLANNED',
  'NOT_VERIFIED',
] as const;

export type FeatureStatus = (typeof FEATURE_STATUSES)[number];
export const featureStatusSchema = z.enum(FEATURE_STATUSES);

/** Icon allowlist — renderer maps keys to Lucide icons, content never imports. */
export const CONTENT_ICON_KEYS = [
  'layers',
  'radar',
  'combine',
  'eye',
  'navigation',
  'truck',
  'scan-search',
  'factory',
  'cpu',
] as const;

export type ContentIconKey = (typeof CONTENT_ICON_KEYS)[number];
export const contentIconKeySchema = z.enum(CONTENT_ICON_KEYS);

const BADGE_TONES = ['cyan', 'steel', 'success', 'warning', 'danger'] as const;

const ctaSchema = z.strictObject({ label: contentText(40, 2), href: ctaHrefSchema });
const ctaListSchema = z.array(ctaSchema).min(1, 'At least one CTA is required.').max(3);
const chipsSchema = z.array(contentText(40)).max(6, 'Use at most 6 chips.');

export const roboticsSeoSchema = z.strictObject({
  title: contentText(70, 5),
  description: contentText(180, 20),
  ogImage: contentMediaSchema,
});

export const roboticsHeroSchema = z.strictObject({
  eyebrow: contentText(60),
  heading: contentText(120, 3),
  headingHighlight: contentText(60).optional(),
  intro: contentText(600, 20),
  statusLine: contentText(120).optional(),
  image: contentMediaSchema,
  ctas: ctaListSchema,
});

export const roboticsProblemSchema = z.strictObject({
  eyebrow: contentText(60),
  heading: contentText(120, 3),
  subhead: contentText(400, 10),
  items: z
    .array(z.strictObject({ title: contentText(100, 3), description: contentText(400, 10) }))
    .min(1)
    .max(6),
  closing: contentText(400).optional(),
});

export const roboticsSolutionSchema = z.strictObject({
  eyebrow: contentText(60),
  heading: contentText(120, 3),
  subhead: contentText(400, 10),
  steps: z
    .array(z.strictObject({ title: contentText(100, 3), description: contentText(400, 10) }))
    .min(1)
    .max(6),
  note: contentText(400).optional(),
});

export const roboticsTechnologySchema = z.strictObject({
  key: stableKeySchema,
  name: contentText(80, 2),
  description: contentText(600, 10),
  status: featureStatusSchema,
  iconKey: contentIconKeySchema,
  eyebrow: contentText(60).optional(),
  chips: chipsSchema.optional(),
});

export type RoboticsTechnology = z.infer<typeof roboticsTechnologySchema>;

export const roboticsFlagshipSchema = z.strictObject({
  eyebrow: contentText(60),
  heading: contentText(120, 3),
  subhead: contentText(400, 10),
  body: contentText(800, 20),
  badge: z.strictObject({ label: contentText(60, 2), tone: z.enum(BADGE_TONES) }),
  note: contentText(400).optional(),
  chips: chipsSchema.optional(),
  image: contentMediaSchema,
  ctas: ctaListSchema,
});

/** Status is required so no spec renders without an explicit verification state. */
export const roboticsSpecSchema = z.strictObject({
  group: contentText(40).optional(),
  label: contentText(80, 2),
  value: contentText(160),
  status: featureStatusSchema,
});

export const roboticsMilestoneSchema = z.strictObject({
  label: contentText(40, 2),
  title: contentText(120, 3),
  description: contentText(400, 10),
  status: featureStatusSchema,
});

export const roboticsRoadmapItemSchema = z.strictObject({
  label: contentText(40, 2),
  title: contentText(120, 3),
  description: contentText(400, 10),
});

export const roboticsPilotSchema = z.strictObject({
  eyebrow: contentText(60).optional(),
  heading: contentText(120, 3),
  description: contentText(600, 20),
  eligibility: z.array(contentText(200, 3)).min(1).max(8),
  cta: ctaSchema,
});

export const roboticsFutureDirectionSchema = z.strictObject({
  iconKey: contentIconKeySchema,
  eyebrow: contentText(60).optional(),
  title: contentText(100, 3),
  description: contentText(400, 10),
  status: featureStatusSchema.optional(),
  chips: chipsSchema.optional(),
});

/**
 * Full page document. Strict at every level; duplicate technology keys are
 * rejected because they are the stable identity used by editor and renderer.
 */
export const roboticsContentSchema = z
  .strictObject({
    schemaVersion: z.literal(ROBOTICS_CONTENT_SCHEMA_VERSION),
    seo: roboticsSeoSchema,
    hero: roboticsHeroSchema,
    problem: roboticsProblemSchema,
    solution: roboticsSolutionSchema,
    technologies: z
      .array(roboticsTechnologySchema)
      .min(1, 'At least one technology is required.')
      .max(12),
    flagship: roboticsFlagshipSchema,
    technicalSpecs: z.array(roboticsSpecSchema).max(40),
    milestones: z.array(roboticsMilestoneSchema).min(1).max(12),
    roadmap: z.array(roboticsRoadmapItemSchema).min(1).max(8),
    pilot: roboticsPilotSchema,
    futureDirections: z.array(roboticsFutureDirectionSchema).max(12),
  })
  .superRefine((document, ctx) => {
    const seen = new Set<string>();
    document.technologies.forEach((technology, index) => {
      if (seen.has(technology.key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['technologies', index, 'key'],
          message: `Duplicate technology key "${technology.key}".`,
        });
      }
      seen.add(technology.key);
    });
  });

export type RoboticsContent = z.infer<typeof roboticsContentSchema>;
