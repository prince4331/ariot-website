'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createSaveQueue, type QueueState, type SaveResult } from '@/lib/admin/product-save-queue';
import type { AdminBlogPostEditorDto } from '@/server/admin/blog/get-blog-post';
import type { BlogStatusValue } from '@/server/admin/blog/blog-schema';
import { insertMarkdownImageAtCursor } from '@/lib/blog/markdown-images';
import { BlogEditorForm } from './blog-editor-form';
import {
  BLOG_STATUS_LABEL,
  blogFormToData,
  createBlogPostRequest,
  emptyBlogForm,
  fieldErrorsOf,
  normalizeSlugInput,
  postToBlogForm,
  type BlogCategoryOption,
  type BlogEditorFormState,
  type BlogEditorResult,
} from './blog-editor-primitives';

export type { BlogCategoryOption };
type FormState = BlogEditorFormState;

/**
 * BlogEditor — L3 Minimal Marketing CMS editor.
 *
 * Handles both create and edit modes. Edit uses the shared single-flight save
 * queue (`lib/admin/product-save-queue`). Publication state changes are
 * EXPLICIT only — the status select is a read-only chip; publishing happens
 * through dedicated Publish / Unpublish buttons so no auto-save can publish a
 * post by accident.
 */

// ── Types ────────────────────────────────────────────────────────────────────

interface BlogEditorProps {
  mode: 'create' | 'edit';
  post?: AdminBlogPostEditorDto;
  categories: BlogCategoryOption[];
  canWrite: boolean;
  canReadMedia?: boolean;
  canUploadMedia?: boolean;
}
// ── Component ────────────────────────────────────────────────────────────────

export function BlogEditor({
  mode,
  post,
  categories,
  canWrite,
  canReadMedia = true,
  canUploadMedia = true,
}: BlogEditorProps) {
  const router = useRouter();
  const routerRef = useRef<typeof router | null>(null);
  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  const initialStatus: BlogStatusValue =
    mode === 'edit' && post ? (post.status as BlogStatusValue) : 'DRAFT';

  const [form, setForm] = useState<FormState>(() =>
    post ? postToBlogForm(post) : { ...emptyBlogForm(), categoryId: categories[0]?.id ?? '' },
  );
  const [currentStatus, setCurrentStatus] = useState<BlogStatusValue>(initialStatus);
  const [saveState, setSaveState] = useState<QueueState>('idle');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [slugManual, setSlugManual] = useState(false);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(post?.coverUrl ?? null);
  const [coverUploading, setCoverUploading] = useState(false);
  const [inlineUploading, setInlineUploading] = useState(false);

  const statusRef = useRef<BlogStatusValue>(initialStatus);
  const queueRef = useRef<ReturnType<typeof createSaveQueue<FormState>> | null>(null);
  const selectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });

  useEffect(() => {
    if (mode !== 'edit' || !canWrite || !post) return;
    const queue = createSaveQueue<FormState>({
      initialToken: post.updatedAt,
      debounceMs: 1000,
      mutate: async (snapshot, token) => {
        const body = {
          expectedUpdatedAt: token,
          data: blogFormToData(snapshot, statusRef.current),
        };
        try {
          const res = await fetch(`/api/admin/blog/${post.id}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
          const result: BlogEditorResult = await res.json();
          if (result.ok) {
            return { ok: true, updatedAt: result.updatedAt } satisfies SaveResult;
          }
          if (result.type === 'conflict') {
            setFormError(result.message ?? 'This post was updated elsewhere.');
            setSaveState('conflict');
          } else if (result.type === 'validation') {
            setFieldErrors(fieldErrorsOf(result));
            setFormError('Some fields are invalid.');
          } else if (result.type === 'duplicate') {
            setFieldErrors({ slug: [result.message ?? 'This slug is already in use.'] });
          } else {
            setFormError(result.message ?? 'Save failed.');
          }
          // Map the editor failure taxonomy onto the shared queue's SaveResult.
          // 'not_found' surfaces to the operator as a generic save failure.
          const queueType = result.type === 'not_found' ? ('error' as const) : result.type;
          return { ok: false, type: queueType } satisfies SaveResult;
        } catch {
          setFormError('Could not reach the server.');
          return { ok: false, type: 'error' };
        }
      },
      onStateChange: setSaveState,
      onTokenUpdate: () => {},
    });
    queueRef.current = queue;
    return () => {
      queue.dispose();
      queueRef.current = null;
    };
  }, [mode, canWrite, post]);

  // (Slug auto-generation moved into `updateField` — see below.)

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    if (key === 'slug') {
      setSlugManual(true);
    }
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'title' && !slugManual && mode === 'create') {
        next.slug = normalizeSlugInput(value as string);
      }
      return next;
    });
    setFormError(null);
    setFieldErrors((prev) => {
      if (!prev[String(key)]) return prev;
      const next = { ...prev };
      delete next[String(key)];
      return next;
    });
  }

  function selectCover(mediaId: string | null, mediaUrl?: string | null) {
    updateField('coverImageId', mediaId ?? '');
    setCoverPreviewUrl(mediaId ? (mediaUrl ?? null) : null);
  }

  function insertBodyBlock(block: string) {
    setForm((prev) => {
      const { nextBody, nextCursor } = insertMarkdownImageAtCursor(
        prev.body,
        selectionRef.current.start,
        selectionRef.current.end,
        block,
      );
      selectionRef.current = { start: nextCursor, end: nextCursor };
      return { ...prev, body: nextBody };
    });
    setFormError(null);
  }

  function updateBody(updater: (prevBody: string) => string) {
    setForm((prev) => ({ ...prev, body: updater(prev.body) }));
    setFormError(null);
  }

  const isUploadingMedia = coverUploading || inlineUploading;

  async function submitWithStatus(status: BlogStatusValue): Promise<void> {
    if (!canWrite) return;
    if (status === 'PUBLISHED' && isUploadingMedia) return;
    statusRef.current = status;
    setCurrentStatus(status);
    setFormError(null);

    if (mode === 'create') {
      const result = await createBlogPostRequest(form, status);
      if (!result.ok) {
        if (result.type === 'validation') setFieldErrors(fieldErrorsOf(result));
        else if (result.type === 'duplicate')
          setFieldErrors({ slug: [result.message ?? 'This slug is already in use.'] });
        else setFormError(result.message ?? 'Could not save the post.');
        return;
      }
      if (result.id) routerRef.current?.push(`/admin/blog/${result.id}`);
      return;
    }

    queueRef.current?.schedule(form);
    queueRef.current?.flush();
  }

  const readOnly = !canWrite;
  const isPublished = currentStatus === 'PUBLISHED';
  const statusInfo = BLOG_STATUS_LABEL[currentStatus] ?? BLOG_STATUS_LABEL.DRAFT;

  return (
    <BlogEditorForm
      mode={mode}
      post={post}
      form={form}
      categories={categories}
      readOnly={readOnly}
      canReadMedia={canReadMedia}
      canUploadMedia={canUploadMedia}
      coverPreviewUrl={coverPreviewUrl}
      isUploadingMedia={isUploadingMedia}
      isPublished={isPublished}
      statusInfo={statusInfo}
      saveState={saveState}
      fieldErrors={fieldErrors}
      formError={formError}
      slugManual={slugManual}
      updateField={updateField}
      onSelectCover={selectCover}
      onInsertBodyBlock={insertBodyBlock}
      onUpdateBody={updateBody}
      onSelectionChange={(start, end) => {
        selectionRef.current = { start, end };
      }}
      onCoverUploadingChange={setCoverUploading}
      onInlineUploadingChange={setInlineUploading}
      submitWithStatus={submitWithStatus}
      setSlugManual={setSlugManual}
    />
  );
}
