/**
 * Validates stored CMS JSON with the canonical CMS01 schema (CMS03-B1).
 *
 * Never substitutes fallback data: malformed documents, wrong shapes, and
 * unsupported schema versions all raise InvalidContentError so the caller sees
 * an explicit invalid-content state rather than corrupted or invented copy.
 */

import {
  ROBOTICS_CONTENT_SCHEMA_VERSION,
  roboticsContentSchema,
  type RoboticsContent,
} from '@/lib/content/robotics-content-schema';
import { InvalidContentError } from './content-read-errors';
import type { ContentPageStatusValue } from './content-read-types';

const ALLOWED_STATUSES: readonly string[] = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];

export function validatePageStatus(value: string): ContentPageStatusValue {
  if (!ALLOWED_STATUSES.includes(value)) throw new InvalidContentError();
  return value as ContentPageStatusValue;
}

export function validateSchemaVersion(value: number): number {
  if (!Number.isInteger(value) || value !== ROBOTICS_CONTENT_SCHEMA_VERSION) {
    throw new InvalidContentError();
  }
  return value;
}

export function validateContentDocument(raw: unknown): RoboticsContent {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new InvalidContentError();
  }
  if ((raw as { schemaVersion?: unknown }).schemaVersion !== ROBOTICS_CONTENT_SCHEMA_VERSION) {
    throw new InvalidContentError();
  }
  const parsed = roboticsContentSchema.safeParse(raw);
  if (!parsed.success) throw new InvalidContentError();
  return parsed.data;
}

/** Only an explicit SQL NULL means "no published document". */
export function validateOptionalContentDocument(raw: unknown): RoboticsContent | null {
  if (raw === null) return null;
  return validateContentDocument(raw);
}
