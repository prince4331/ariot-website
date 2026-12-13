'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, Eye, PenLine } from 'lucide-react';
import type { AdminBlogPostEditorDto } from '@/server/admin/blog/get-blog-post';
import type { BlogStatusValue } from '@/server/admin/blog/blog-schema';
import type { QueueState } from '@/lib/admin/product-save-queue';
import { AdminStatusChip } from '@/components/admin/admin-status-chip';
import { cn } from '@/lib/utils/cn';
import { BlogArticlePreview } from './blog-article-preview';
import { BlogEditorMetaFields } from './blog-editor-meta-fields';
import { BlogEditorSidebar } from './blog-editor-sidebar';
import { BlogImageToolbar } from './blog-image-toolbar';
import {
  BlogCategoryOption,
  BlogEditorFormState,
  Field,
  inputClass,
  normalizeSlugInput,
  StatusSaveIndicator,
} from './blog-editor-primitives';

export interface BlogEditorFormProps {
  mode: 'create' | 'edit';
  post?: AdminBlogPostEditorDto;
  form: BlogEditorFormState;
  categories: BlogCategoryOption[];
  readOnly: boolean;
  canReadMedia: boolean;
  canUploadMedia: boolean;
  coverPreviewUrl: string | null;
  isUploadingMedia: boolean;
  isPublished: boolean;
  statusInfo: { label: string; variant: 'neutral' | 'warning' | 'success' | 'inactive' };
  saveState: QueueState;
  fieldErrors: Record<string, string[]>;
  formError: string | null;
  slugManual: boolean;
  updateField: <K extends keyof BlogEditorFormState>(key: K, value: BlogEditorFormState[K]) => void;
  onSelectCover: (mediaId: string | null, mediaUrl?: string | null) => void;
  onInsertBodyBlock: (block: string) => void;
  onUpdateBody: (updater: (prevBody: string) => string) => void;
  onSelectionChange: (start: number, end: number) => void;
  onCoverUploadingChange: (uploading: boolean) => void;
  onInlineUploadingChange: (uploading: boolean) => void;
  submitWithStatus: (status: BlogStatusValue) => void;
  setSlugManual: (v: boolean) => void;
}

export function BlogEditorForm(props: BlogEditorFormProps) {
  const {
    mode,
    post,
    form,
    categories,
    readOnly,
    canReadMedia,
    canUploadMedia,
    coverPreviewUrl,
    isUploadingMedia,
    isPublished,
    statusInfo,
    saveState,
    fieldErrors,
    formError,
    slugManual,
    updateField,
    onSelectCover,
    onInsertBodyBlock,
    onUpdateBody,
    onSelectionChange,
    onCoverUploadingChange,
    onInlineUploadingChange,
    submitWithStatus,
    setSlugManual,
  } = props;

  const [editorMode, setEditorMode] = useState<'write' | 'preview'>('write');

  const isSaving = saveState === 'saving' || saveState === 'dirty' || saveState === 'saved';
  const currentStatusValue: BlogStatusValue = isPublished ? 'PUBLISHED' : 'DRAFT';
  const inputCls = (ro: boolean) => inputClass(ro);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link
            href="/admin/blog"
            className="text-steel-400 hover:text-steel-200 mb-2 inline-flex items-center gap-1.5 rounded text-sm focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to Blog &amp; Updates
          </Link>
          <h1 className="font-display text-steel-50 truncate text-2xl font-semibold tracking-tight">
            {mode === 'create' ? 'New post' : form.title || 'Untitled post'}
          </h1>
          <p className="text-steel-400 mt-0.5 flex items-center gap-2 text-sm">
            <AdminStatusChip variant={statusInfo.variant} label={statusInfo.label} size="sm" />
            {post?.authorName && <span className="text-steel-500">By {post.authorName}</span>}
            {readOnly && (
              <span className="bg-steel-800 text-steel-400 rounded px-2 py-0.5 text-[10px] font-medium">
                Read-only
              </span>
            )}
          </p>
        </div>
        <StatusSaveIndicator saveState={saveState} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="border-steel-800 bg-bg-elevated space-y-5 rounded-lg border p-5">
          <div className="border-steel-800 flex items-center justify-between gap-3 border-b pb-3">
            <div
              role="tablist"
              aria-label="Editor mode"
              className="border-steel-700 bg-bg-base inline-flex rounded-md border p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={editorMode === 'write'}
                onClick={() => setEditorMode('write')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none',
                  editorMode === 'write'
                    ? 'bg-steel-800 text-steel-50'
                    : 'text-steel-400 hover:text-steel-200',
                )}
              >
                <PenLine className="h-3.5 w-3.5" aria-hidden />
                Write
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={editorMode === 'preview'}
                onClick={() => setEditorMode('preview')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none',
                  editorMode === 'preview'
                    ? 'bg-steel-800 text-steel-50'
                    : 'text-steel-400 hover:text-steel-200',
                )}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden />
                Preview
              </button>
            </div>
            {editorMode === 'preview' && (
              <span className="text-steel-500 text-xs">
                Unsaved preview — does not save or publish
              </span>
            )}
          </div>

          {formError && (
            <div className="border-danger/30 bg-danger/10 text-danger flex items-start gap-2 rounded-md border px-3 py-2 text-sm">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {formError}
            </div>
          )}

          {editorMode === 'preview' ? (
            <BlogArticlePreview
              title={form.title}
              excerpt={form.excerpt}
              coverUrl={coverPreviewUrl}
              body={form.body}
            />
          ) : (
            <>
              <Field label="Title" required error={fieldErrors['title']}>
                <input
                  type="text"
                  value={form.title}
                  readOnly={readOnly}
                  onChange={(e) => updateField('title', e.target.value)}
                  placeholder="Post title"
                  className={inputCls(readOnly)}
                />
              </Field>

              <Field
                label="Slug"
                required
                error={fieldErrors['slug']}
                help={
                  slugManual
                    ? `Manual slug — the public URL is /blog/${form.slug || '…'}.`
                    : 'Auto-generated from the title. Type to customise.'
                }
              >
                <input
                  type="text"
                  value={form.slug}
                  readOnly={readOnly}
                  onChange={(e) => {
                    if (!slugManual) setSlugManual(true);
                    updateField('slug', normalizeSlugInput(e.target.value));
                  }}
                  placeholder="post-slug"
                  className={inputCls(readOnly)}
                />
              </Field>

              <Field
                label="Excerpt"
                error={fieldErrors['excerpt']}
                help="One or two sentences shown on cards and in search results."
              >
                <textarea
                  value={form.excerpt}
                  readOnly={readOnly}
                  rows={2}
                  onChange={(e) => updateField('excerpt', e.target.value)}
                  placeholder="Short summary of the post"
                  className={inputCls(readOnly)}
                />
              </Field>

              <Field
                label="Body (Markdown)"
                required
                error={fieldErrors['body']}
                help="Markdown is rendered safely on the public site. Embedded scripts and custom components are never executed."
              >
                <BlogImageToolbar
                  body={form.body}
                  readOnly={readOnly}
                  canUploadMedia={canUploadMedia}
                  canReadMedia={canReadMedia}
                  onInsertBlock={onInsertBodyBlock}
                  onUpdateBody={onUpdateBody}
                  onUploadingChange={onInlineUploadingChange}
                />
                <textarea
                  value={form.body}
                  readOnly={readOnly}
                  rows={18}
                  onChange={(e) => {
                    onSelectionChange(
                      e.currentTarget.selectionStart ?? e.target.value.length,
                      e.currentTarget.selectionEnd ?? e.target.value.length,
                    );
                    updateField('body', e.target.value);
                  }}
                  onSelect={(e) =>
                    onSelectionChange(
                      e.currentTarget.selectionStart ?? 0,
                      e.currentTarget.selectionEnd ?? 0,
                    )
                  }
                  onClick={(e) =>
                    onSelectionChange(
                      e.currentTarget.selectionStart ?? 0,
                      e.currentTarget.selectionEnd ?? 0,
                    )
                  }
                  onKeyUp={(e) =>
                    onSelectionChange(
                      e.currentTarget.selectionStart ?? 0,
                      e.currentTarget.selectionEnd ?? 0,
                    )
                  }
                  onBlur={(e) =>
                    onSelectionChange(
                      e.currentTarget.selectionStart ?? 0,
                      e.currentTarget.selectionEnd ?? 0,
                    )
                  }
                  placeholder={'## Heading\n\nWrite your post in Markdown…'}
                  className={`${inputCls(readOnly)} font-mono text-[13px] leading-relaxed`}
                />
              </Field>
              <BlogEditorMetaFields
                form={form}
                categories={categories}
                readOnly={readOnly}
                fieldErrors={fieldErrors}
                updateField={updateField}
              />
            </>
          )}
        </div>

        <BlogEditorSidebar
          mode={mode}
          post={post}
          form={form}
          coverPreviewUrl={coverPreviewUrl}
          readOnly={readOnly}
          canReadMedia={canReadMedia}
          canUploadMedia={canUploadMedia}
          isUploadingMedia={isUploadingMedia}
          isPublished={isPublished}
          isSaving={isSaving}
          onSave={() => submitWithStatus(currentStatusValue)}
          onPublish={() => submitWithStatus('PUBLISHED')}
          onUnpublish={() => submitWithStatus('DRAFT')}
          onArchive={() => submitWithStatus('ARCHIVED')}
          onSelectCover={onSelectCover}
          onCoverUploadingChange={onCoverUploadingChange}
        />
      </div>
    </div>
  );
}
