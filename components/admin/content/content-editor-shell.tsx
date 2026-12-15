/**
 * Content editor page shell (server component): breadcrumb, identity, and
 * permission-derived capabilities from the validated DTO. All mutable
 * lifecycle state (draft/published/revisions) is owned by the client
 * `RoboticsContentEditor` so post-mutation updates render immediately.
 */

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { AdminStatusChip } from '@/components/admin/admin-status-chip';
import type { ContentPageReadDto } from '@/server/admin/content/content-read-types';
import { RoboticsContentEditor } from './content-editor';
import { isEditorReadOnly, type ContentCapabilities } from './content-capabilities';
import { CONTENT_PAGE_DISPLAY, contentStatusMeta } from './content-display';

const CAPABILITY_LABELS: Array<{ key: keyof ContentCapabilities; label: string }> = [
  { key: 'canRead', label: 'Read' },
  { key: 'canWrite', label: 'Write drafts' },
  { key: 'canPublish', label: 'Publish' },
  { key: 'canUnpublish', label: 'Unpublish' },
  { key: 'canRestore', label: 'Restore revisions' },
];

export function ContentEditorShell({
  dto,
  capabilities,
  canBrowseMedia,
}: {
  dto: ContentPageReadDto;
  capabilities: ContentCapabilities;
  canBrowseMedia: boolean;
}) {
  const display = CONTENT_PAGE_DISPLAY[dto.key];
  const meta = contentStatusMeta(dto.status);

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-sm">
        <ol className="text-steel-400 flex flex-wrap items-center gap-1">
          <li>
            <Link
              href="/admin"
              className="hover:text-steel-100 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
            >
              Control
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="h-3.5 w-3.5" />
          </li>
          <li>
            <Link
              href="/admin/content"
              className="hover:text-steel-100 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
            >
              Website Content
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="h-3.5 w-3.5" />
          </li>
          <li aria-current="page" className="text-steel-100 font-medium">
            {display.name}
          </li>
        </ol>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-steel-50 text-2xl font-semibold tracking-tight">
            {display.name}
          </h1>
          <p className="text-steel-400 mt-1 text-sm">
            Public URL <span className="text-steel-200 font-mono text-xs">{display.publicUrl}</span>
            <span className="text-steel-600 mx-2" aria-hidden>
              ·
            </span>
            <span className="font-mono text-xs">{dto.key}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AdminStatusChip variant={meta.variant} label={meta.label} dot />
          <AdminStatusChip variant="neutral" label={`Schema v${dto.schemaVersion}`} size="sm" />
        </div>
      </div>

      {dto.status === 'ARCHIVED' && (
        <section
          role="alert"
          aria-label="Archived page"
          className="border-warning/30 bg-warning/10 rounded-lg border p-4 text-sm"
        >
          <p className="text-steel-100 font-medium">This page is archived.</p>
          <p className="text-steel-400 mt-1">
            Archived content cannot be published. Its saved draft remains available below.
          </p>
        </section>
      )}

      <section
        aria-label="Your capabilities"
        className="border-steel-800 bg-bg-raised rounded-lg border p-5"
      >
        <h2 className="font-display text-steel-50 text-base font-semibold">Your capabilities</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {CAPABILITY_LABELS.map((cap) => (
            <li key={cap.key}>
              <AdminStatusChip
                variant={capabilities[cap.key] ? 'success' : 'inactive'}
                label={`${cap.label}: ${capabilities[cap.key] ? 'available' : 'not available'}`}
                size="sm"
              />
            </li>
          ))}
        </ul>
        <p className="text-steel-500 mt-3 text-xs">
          {isEditorReadOnly(capabilities, dto.status)
            ? 'Read-only access to this page.'
            : 'Saving and publishing update the CMS state here; the public page reflects them after CMS05 integration.'}
        </p>
      </section>

      <RoboticsContentEditor
        pageKey={dto.key}
        initialDto={dto}
        capabilities={capabilities}
        readOnly={isEditorReadOnly(capabilities, dto.status)}
        canBrowseMedia={canBrowseMedia}
      />
    </div>
  );
}
