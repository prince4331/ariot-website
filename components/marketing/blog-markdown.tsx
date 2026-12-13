import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { isSafeMediaUrl } from '@/lib/blog/markdown-images';

/**
 * BlogMarkdown — DB-backed blog body renderer (L3 Minimal Marketing CMS).
 *
 * BlogPost.body is persisted as plain Markdown (never MDX). Rendering runs
 * through react-markdown, which parses Markdown into React elements — no
 * arbitrary component evaluation, no MDX runtime, no JS execution from
 * database content. GFM (tables, strikethrough) is enabled because the seeded
 * engineering notes use those constructs.
 *
 * Inline images render responsively with original aspect ratios, lazy loading,
 * and safe URL validation.
 */
export function BlogMarkdown({ body }: { body: string }) {
  return (
    <div className="prose-ariot">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={(url) => {
          const transformed = defaultUrlTransform(url);
          return transformed || '';
        }}
        components={{
          img({ src, alt }) {
            const rawSrc = typeof src === 'string' ? src : '';
            if (!rawSrc || !isSafeMediaUrl(rawSrc)) {
              return null;
            }
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={rawSrc}
                alt={alt ?? ''}
                loading="lazy"
                decoding="async"
                className="border-steel-800 mx-auto block h-auto max-w-full rounded-lg border"
              />
            );
          },
        }}
      >
        {body}
      </ReactMarkdown>
    </div>
  );
}
