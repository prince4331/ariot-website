/**
 * Pure editor state + validation core (CMS04-B). Client-safe: depends only
 * on the CMS01 schema. All updates are immutable; incoming DTO objects are
 * never mutated; UI-only row identities never enter the document.
 */

import { roboticsContentSchema, type RoboticsContent } from '@/lib/content/robotics-content-schema';

export type EditorSectionId =
  | 'seo'
  | 'hero'
  | 'problem'
  | 'solution'
  | 'technologies'
  | 'flagship'
  | 'technicalSpecs'
  | 'milestones'
  | 'roadmap'
  | 'pilot'
  | 'futureDirections';

export const EDITOR_SECTIONS: ReadonlyArray<{ id: EditorSectionId; label: string }> = [
  { id: 'seo', label: 'SEO' },
  { id: 'hero', label: 'Hero' },
  { id: 'problem', label: 'Problem' },
  { id: 'solution', label: 'Solution' },
  { id: 'technologies', label: 'Technologies' },
  { id: 'flagship', label: 'Flagship Product' },
  { id: 'technicalSpecs', label: 'Technical Specifications' },
  { id: 'milestones', label: 'Milestones' },
  { id: 'roadmap', label: 'Roadmap' },
  { id: 'pilot', label: 'Pilot Program' },
  { id: 'futureDirections', label: 'Future Directions' },
];

const SECTION_IDS = new Set<string>(EDITOR_SECTIONS.map((s) => s.id));

/** Deep clone via structured data (documents are plain JSON values). */
export function cloneDocument(document: RoboticsContent): RoboticsContent {
  return JSON.parse(JSON.stringify(document)) as RoboticsContent;
}

/** New document with one top-level section replaced; input untouched. */
export function withSection<K extends EditorSectionId>(
  document: RoboticsContent,
  section: K,
  value: RoboticsContent[K],
): RoboticsContent {
  return { ...document, [section]: value };
}

/** Deep equality ignoring keys whose value is undefined (optional fields). */
export function documentsEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => documentsEqual(item, b[i]));
  }
  if (a !== null && b !== null && typeof a === 'object' && typeof b === 'object') {
    const aObj = a as Record<string, unknown>;
    const bObj = b as Record<string, unknown>;
    const keys = new Set([
      ...Object.keys(aObj).filter((k) => aObj[k] !== undefined),
      ...Object.keys(bObj).filter((k) => bObj[k] !== undefined),
    ]);
    return [...keys].every((k) => documentsEqual(aObj[k], bObj[k]));
  }
  return false;
}

export function isDocumentDirty(original: RoboticsContent, current: RoboticsContent): boolean {
  return !documentsEqual(original, current);
}

/** Plain-object copy without `key` (used to clear optional fields). */
export function withoutKey<T extends object>(obj: T, key: keyof T): T {
  const next: Record<string, unknown> = { ...(obj as Record<string, unknown>) };
  delete next[key as string];
  return next as T;
}

// ── Immutable array operations (also reused for UI row-id alignment) ─────────

export function insertAt<T>(items: readonly T[], index: number, item: T): T[] {
  const next = [...items];
  next.splice(index, 0, item);
  return next;
}

export function removeAt<T>(items: readonly T[], index: number): T[] {
  return items.filter((_, i) => i !== index);
}

export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved as T);
  return next;
}

export function replaceAt<T>(items: readonly T[], index: number, item: T): T[] {
  return items.map((existing, i) => (i === index ? item : existing));
}

// ── Empty-item factories (schema-valid shapes, intentionally blank text) ─────

export type TechnologyItem = RoboticsContent['technologies'][number];
export type CtaItem = RoboticsContent['hero']['ctas'][number];
export type ProblemItem = RoboticsContent['problem']['items'][number];
export type SpecItem = RoboticsContent['technicalSpecs'][number];
export type MilestoneItem = RoboticsContent['milestones'][number];
export type RoadmapItem = RoboticsContent['roadmap'][number];
export type FutureDirectionItem = RoboticsContent['futureDirections'][number];

export const createEmptyCta = (): CtaItem => ({ label: '', href: '' });
export const createEmptyProblemItem = (): ProblemItem => ({ title: '', description: '' });
export const createEmptyStep = (): ProblemItem => ({ title: '', description: '' });
export const createEmptyTechnology = (): TechnologyItem => ({
  key: '',
  name: '',
  description: '',
  status: 'NOT_VERIFIED',
  iconKey: 'cpu',
});
export const createEmptySpec = (): SpecItem => ({ label: '', value: '', status: 'NOT_VERIFIED' });
export const createEmptyMilestone = (): MilestoneItem => ({
  label: '',
  title: '',
  description: '',
  status: 'NOT_VERIFIED',
});
export const createEmptyRoadmapItem = (): RoadmapItem => ({
  label: '',
  title: '',
  description: '',
});
export const createEmptyFutureDirection = (): FutureDirectionItem => ({
  iconKey: 'cpu',
  title: '',
  description: '',
});
export const createEmptyEligibility = (): string => '';

// ── Validation mapping ────────────────────────────────────────────────────────

export interface EditorValidationIssue {
  section: EditorSectionId | 'general';
  /** Dot-joined Zod path, e.g. `hero.ctas.0.href`. */
  pathKey: string;
  message: string;
}

export interface EditorValidationResult {
  valid: boolean;
  issues: EditorValidationIssue[];
  /** Error messages keyed by dot-joined path. */
  byPath: Map<string, string[]>;
  /** Sections containing at least one issue. */
  sectionsWithIssues: ReadonlySet<EditorSectionId>;
}

/** Validate the whole editable document with the authoritative CMS01 schema. */
export function validateEditorDocument(document: RoboticsContent): EditorValidationResult {
  const parsed = roboticsContentSchema.safeParse(document);
  const byPath = new Map<string, string[]>();
  const sectionsWithIssues = new Set<EditorSectionId>();
  if (parsed.success) {
    return { valid: true, issues: [], byPath, sectionsWithIssues };
  }
  const issues: EditorValidationIssue[] = parsed.error.issues.map((issue) => {
    const pathKey = issue.path.map(String).join('.');
    const first = String(issue.path[0] ?? '');
    const section = SECTION_IDS.has(first) ? (first as EditorSectionId) : 'general';
    if (section !== 'general') sectionsWithIssues.add(section);
    return { section, pathKey, message: issue.message };
  });
  for (const issue of issues) {
    const existing = byPath.get(issue.pathKey) ?? [];
    existing.push(issue.message);
    byPath.set(issue.pathKey, existing);
  }
  return { valid: false, issues, byPath, sectionsWithIssues };
}

export function fieldErrors(
  result: EditorValidationResult,
  path: ReadonlyArray<string | number>,
): string[] | undefined {
  return result.byPath.get(path.map(String).join('.'));
}

/**
 * Serialize for later persistence: plain JSON without undefined-valued keys
 * and never any UI-only row identities (they live outside the document).
 */
export function serializeEditorDocument(document: RoboticsContent): RoboticsContent {
  return JSON.parse(JSON.stringify(document)) as RoboticsContent;
}
