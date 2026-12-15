/** Structured editor client root (CMS04-C): renders lifecycle hook state. */

'use client';

import { useState } from 'react';
import type { ContentPageReadDto } from '@/server/admin/content/content-read-types';
import { EDITOR_SECTIONS, type EditorSectionId } from './content-editor-state';
import {
  canPublishNow,
  canRestoreNow,
  canSave,
  canUnpublishNow,
} from './content-editor-operations';
import { useContentLifecycle } from './use-content-lifecycle';
import { ContentEditorToolbar } from './content-editor-toolbar';
import { EditorSectionBody } from './content-editor-sections';
import { ContentDraftPreview } from './content-preview';
import { ContentRevisionPanel } from './content-revision-panel';
import { AdminStatusChip } from '@/components/admin/admin-status-chip';
import { contentStatusMeta, formatContentTimestamp } from './content-display';
import type { ContentCapabilities } from './content-capabilities';
import { cn } from '@/lib/utils/cn';

interface RoboticsContentEditorProps {
  pageKey: string;
  initialDto: ContentPageReadDto;
  capabilities: ContentCapabilities;
  readOnly: boolean;
  canBrowseMedia: boolean;
}

export function RoboticsContentEditor(props: RoboticsContentEditorProps) {
  const { pageKey, initialDto, capabilities, readOnly, canBrowseMedia } = props;
  const life = useContentLifecycle({ pageKey, initialDto, capabilities, readOnly });
  const { state } = life;
  const [selected, setSelected] = useState<EditorSectionId>('seo');
  const [previewOpen, setPreviewOpen] = useState(false);

  const errorsFor = (path: string): string[] | undefined => {
    const found = life.validation.byPath.get(path);
    return found?.length ? found : undefined;
  };
  const issueCountFor = (section: EditorSectionId): number =>
    life.validation.issues.filter((issue) => issue.section === section).length;
  const meta = contentStatusMeta(state.status);
  const activeLabel = EDITOR_SECTIONS.find((s) => s.id === selected)?.label ?? selected;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <AdminStatusChip variant={meta.variant} label={meta.label} dot />
        <span className="text-steel-400">
          Saved{' '}
          <time dateTime={state.token} className="text-steel-200">
            {formatContentTimestamp(state.token)}
          </time>
        </span>
        <span className="text-steel-400">
          Published{' '}
          <time dateTime={state.publishedAt ?? undefined} className="text-steel-200">
            {formatContentTimestamp(state.publishedAt)}
          </time>
        </span>
      </div>

      <ContentEditorToolbar
        state={state}
        dirty={life.dirty}
        valid={life.validation.valid}
        readOnly={readOnly}
        canSaveAction={canSave(state, life.ctx)}
        canPublishAction={canPublishNow(state, life.ctx)}
        canUnpublishAction={canUnpublishNow(state, life.ctx)}
        previewOpen={previewOpen}
        onSave={() => void life.save()}
        onPublish={() => void life.publish()}
        onUnpublish={() => void life.unpublish()}
        onReset={life.reset}
        onTogglePreview={() => setPreviewOpen((v) => !v)}
        onRetryRefresh={() => void life.retryRefresh()}
        onRetryCacheRevalidation={() => void life.retryCacheRevalidation()}
        onReloadSaved={() => void life.reloadSaved()}
      />

      {!life.validation.valid && (
        <div role="alert" className="border-danger/30 bg-danger/10 rounded-md border px-3 py-2">
          <p className="text-steel-100 text-sm font-medium">
            Fix {life.validation.issues.length} highlighted field
            {life.validation.issues.length === 1 ? '' : 's'} before saving:
          </p>
          <ul className="text-danger mt-1 list-disc space-y-0.5 pl-5 text-xs">
            {life.validation.issues.slice(0, 8).map((issue, i) => (
              <li key={`${issue.pathKey}-${i}`}>
                {issue.pathKey || 'document'}: {issue.message}
              </li>
            ))}
          </ul>
          {life.validation.issues.length > 8 && (
            <p className="text-danger mt-1 text-xs">
              …and {life.validation.issues.length - 8} more in the highlighted sections.
            </p>
          )}
        </div>
      )}

      {previewOpen && <ContentDraftPreview document={state.current} />}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[15rem_1fr]">
        <nav
          aria-label="Content sections"
          className="border-steel-800 bg-bg-raised h-fit rounded-lg border p-3 lg:sticky lg:top-20"
        >
          <h2 className="text-steel-200 px-2 text-sm font-semibold">Sections</h2>
          <ul className="mt-2 flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
            {EDITOR_SECTIONS.map((section) => {
              const count = issueCountFor(section.id);
              const active = section.id === selected;
              return (
                <li key={section.id} className="shrink-0">
                  <button
                    type="button"
                    aria-current={active ? 'true' : undefined}
                    onClick={() => setSelected(section.id)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm whitespace-nowrap transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none',
                      active
                        ? 'bg-cyan-faint text-cyan-300'
                        : 'text-steel-300 hover:bg-bg-elevated hover:text-steel-100',
                    )}
                  >
                    <span className="flex-1">{section.label}</span>
                    {count > 0 && (
                      <span
                        className="bg-danger text-bg-base inline-flex min-w-5 items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold"
                        aria-label={`${count} validation issues`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <section
          aria-label={activeLabel}
          className="border-steel-800 bg-bg-raised min-w-0 rounded-lg border p-5"
        >
          <h2 className="font-display text-steel-50 mb-4 text-lg font-semibold">{activeLabel}</h2>
          <div key={`${selected}:${life.resetKey}`}>
            <EditorSectionBody
              section={selected}
              document={state.current}
              onChangeSection={life.updateSection}
              disabled={readOnly || life.busy}
              canBrowseMedia={canBrowseMedia}
              errorsFor={errorsFor}
            />
          </div>
        </section>
      </div>

      <ContentRevisionPanel
        revisions={state.revisions}
        canRestoreAction={canRestoreNow(state, life.ctx)}
        busy={life.busy}
        onRestore={(revision) => void life.restore(revision)}
      />
    </div>
  );
}
