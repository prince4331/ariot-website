'use client';

import { BlogMarkdown } from '@/components/marketing/blog-markdown';
import { isSafeMediaUrl } from '@/lib/blog/markdown-images';

interface BlogArticlePreviewProps {
  title: string;
  excerpt: string;
  coverUrl: string | null;
  body: string;
}

/**
 * BlogArticlePreview — renders the current unsaved article in the admin editor
 * using the same `BlogMarkdown` renderer as `/blog/[slug]`.
 * Purely presentational: never saves or publishes.
 */
export function BlogArticlePreview({ title, excerpt, coverUrl, body }: BlogArticlePreviewProps) {
  const safeCoverUrl = coverUrl && isSafeMediaUrl(coverUrl) ? coverUrl : null;
  const hasContent = Boolean(title.trim() || excerpt.trim() || safeCoverUrl || body.trim());

  if (!hasContent) {
    return (
      <div className="border-steel-800 bg-bg-base text-steel-500 rounded-md border border-dashed px-6 py-12 text-center text-sm">
        Nothing to preview yet. Switch to Write mode to add a title, cover image, or body.
      </div>
    );
  }

  return (
    <div className="border-steel-800 bg-bg-base rounded-md border p-6 sm:p-8">
      <article aria-label={title || 'Article preview'} className="mx-auto max-w-3xl space-y-6">
        {title.trim() && (
          <h2 className="font-display text-steel-100 text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">
            {title}
          </h2>
        )}

        {safeCoverUrl && (
          <figure className="overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={safeCoverUrl}
              alt={title.trim() || 'Article cover image'}
              className="border-steel-800 mx-auto block h-auto max-w-full rounded-xl border"
            />
          </figure>
        )}

        {excerpt.trim() && (
          <p className="text-steel-200 text-base leading-relaxed font-medium sm:text-lg">
            {excerpt}
          </p>
        )}

        {body.trim() ? (
          <BlogMarkdown body={body} />
        ) : (
          <p className="text-steel-500 text-sm italic">Article body is empty.</p>
        )}
      </article>
    </div>
  );
}
