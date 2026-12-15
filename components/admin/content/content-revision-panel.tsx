/**
 * Revision history + restoration panel (CMS04-C).
 *
 * Shows only the metadata the authorized read DTO already exposes
 * (number, published timestamp, publisher id where present). Restoration
 * goes through the operations model in the editor root: both permissions,
 * dirty-discard confirmation, and no automatic publication.
 */

'use client';

import { History, RotateCcw } from 'lucide-react';
import type { ContentRevisionMetadataDto } from '@/server/admin/content/content-read-types';
import { formatContentTimestamp } from './content-display';

interface RevisionPanelProps {
  revisions: readonly ContentRevisionMetadataDto[] | undefined;
  canRestoreAction: boolean;
  busy: boolean;
  onRestore: (revision: number) => void;
}

export function ContentRevisionPanel({
  revisions,
  canRestoreAction,
  busy,
  onRestore,
}: RevisionPanelProps) {
  return (
    <section
      aria-label="Revision history"
      className="border-steel-800 bg-bg-raised rounded-lg border p-5"
    >
      <h3 className="font-display text-steel-50 flex items-center gap-2 text-base font-semibold">
        <History className="h-4 w-4 text-cyan-400" aria-hidden /> Revision history
      </h3>
      {revisions === undefined ? (
        <p className="text-steel-500 mt-2 text-sm">Loading revision history…</p>
      ) : revisions.length === 0 ? (
        <p className="text-steel-500 mt-2 text-sm">
          No published revisions yet. Publishing the saved draft creates the first revision.
        </p>
      ) : (
        <ul className="divide-steel-800 mt-3 divide-y">
          {[...revisions]
            .sort((a, b) => b.revision - a.revision)
            .map((rev) => (
              <li key={rev.revision} className="flex flex-wrap items-center gap-3 py-2">
                <span className="text-steel-100 text-sm font-medium">Revision {rev.revision}</span>
                <time dateTime={rev.publishedAt} className="text-steel-400 text-sm">
                  {formatContentTimestamp(rev.publishedAt)}
                </time>
                {rev.publishedBy && (
                  <span className="text-steel-500 font-mono text-xs">by {rev.publishedBy}</span>
                )}
                {canRestoreAction && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRestore(rev.revision)}
                    className="border-steel-700 bg-bg-elevated text-steel-200 ml-auto inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors duration-200 hover:border-cyan-400 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Restore to draft
                  </button>
                )}
              </li>
            ))}
        </ul>
      )}
      <p className="text-steel-500 mt-3 text-xs">
        Restoration copies a historical snapshot into the saved draft only. It never publishes
        automatically and never changes historical revisions or the live published content.
      </p>
    </section>
  );
}
