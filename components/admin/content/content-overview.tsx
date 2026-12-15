/**
 * Website Content overview row (CMS04-A).
 *
 * Renders exactly the DTO fields returned by the content read service —
 * status, timestamps, schema version — or an honest per-page state when no
 * DTO exists. Never fabricates publication metadata. Server component.
 */

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { AdminStatusChip } from '@/components/admin/admin-status-chip';
import type { AdminContentLoadResult } from '@/server/admin/content/admin-content-loader';
import type { ContentPageKey } from '@/server/admin/content/content-page-keys';
import { CONTENT_PAGE_DISPLAY, contentStatusMeta, formatContentTimestamp } from './content-display';

const STATE_LABEL: Record<string, string> = {
  not_found: 'Not initialized',
  unavailable: 'Store unavailable',
  invalid: 'Invalid stored content',
  error: 'Unable to load',
  unsupported: 'Unsupported',
};

export function ContentOverviewRow({
  pageKey,
  result,
}: {
  pageKey: ContentPageKey;
  result: AdminContentLoadResult;
}) {
  const display = CONTENT_PAGE_DISPLAY[pageKey];
  const ready = result.kind === 'ready' ? result.dto : null;
  const meta = ready ? contentStatusMeta(ready.status) : null;
  const stateLabel = ready ? null : (STATE_LABEL[result.kind] ?? 'Unable to load');
  const showManage = ready !== null || result.kind === 'not_found';

  return (
    <article className="border-steel-800 bg-bg-raised rounded-lg border p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-steel-50 text-lg font-semibold tracking-tight">
            {display.name}
          </h2>
          <p className="text-steel-400 mt-1 text-sm">
            Public URL <span className="text-steel-200 font-mono text-xs">{display.publicUrl}</span>
            <span className="text-steel-600 mx-2" aria-hidden>
              ·
            </span>
            Key <span className="text-steel-200 font-mono text-xs">{pageKey}</span>
          </p>
        </div>
        {meta ? (
          <AdminStatusChip variant={meta.variant} label={meta.label} dot />
        ) : (
          <AdminStatusChip variant="warning" label={stateLabel ?? 'Unable to load'} dot />
        )}
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-steel-500 text-xs font-medium tracking-wide uppercase">Updated</dt>
          <dd className="text-steel-200 mt-1">
            {ready ? (
              <time dateTime={ready.updatedAt}>{formatContentTimestamp(ready.updatedAt)}</time>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div>
          <dt className="text-steel-500 text-xs font-medium tracking-wide uppercase">Published</dt>
          <dd className="text-steel-200 mt-1">
            {ready ? (
              <time dateTime={ready.publishedAt ?? undefined}>
                {formatContentTimestamp(ready.publishedAt)}
              </time>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div>
          <dt className="text-steel-500 text-xs font-medium tracking-wide uppercase">
            Schema version
          </dt>
          <dd className="text-steel-200 mt-1">{ready ? `v${ready.schemaVersion}` : '—'}</dd>
        </div>
      </dl>

      {showManage && (
        <div className="mt-5">
          <Link
            href={`/admin/content/${pageKey}`}
            className="text-bg-base inline-flex items-center gap-1.5 rounded-md bg-cyan-400 px-3 py-2 text-sm font-semibold transition-colors duration-200 hover:bg-cyan-300 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
          >
            Manage Content
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      )}
    </article>
  );
}
