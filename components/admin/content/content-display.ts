/**
 * Display metadata for supported CMS pages (CMS04-A).
 *
 * Pure presentational helpers fed exclusively by the validated read DTO:
 * page identity comes from the supported-key registry, status/timestamps
 * from the DTO itself. Nothing here fabricates publication state.
 */

import type { AdminStatusVariant } from '@/components/admin/admin-status-chip';
import type { ContentPageKey } from '@/server/admin/content/content-page-keys';
import type { ContentPageStatusValue } from '@/server/admin/content/content-read-types';

export interface ContentPageDisplay {
  name: string;
  publicUrl: string;
}

/** Exhaustive registry display metadata for every supported page key. */
export const CONTENT_PAGE_DISPLAY: Record<ContentPageKey, ContentPageDisplay> = {
  robotics: { name: 'Robotics & CleanBot', publicUrl: '/robotics' },
};

export interface ContentStatusMeta {
  label: string;
  variant: AdminStatusVariant;
}

export function contentStatusMeta(status: ContentPageStatusValue): ContentStatusMeta {
  switch (status) {
    case 'PUBLISHED':
      return { label: 'Published', variant: 'success' };
    case 'ARCHIVED':
      return { label: 'Archived', variant: 'warning' };
    case 'DRAFT':
      return { label: 'Draft', variant: 'neutral' };
  }
}

/**
 * Format an ISO timestamp from the DTO for display (UTC, deterministic).
 * A null value (never published) renders honestly instead of a fake date.
 */
export function formatContentTimestamp(iso: string | null): string {
  if (iso === null) return 'Not published yet';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Not published yet';
  return `${date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  })} UTC`;
}
