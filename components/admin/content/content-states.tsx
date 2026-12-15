/**
 * Explicit CMS admin states (CMS04-A): unauthorized, unsupported key, page
 * not initialized, store unavailable, invalid stored document, failure.
 * Server-component presentational panels — no mutation actions, no retry
 * buttons that would imply a write path exists in this foundation step.
 */

import { AlertCircle, Database, FileQuestion, Inbox, Lock } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export type ContentStateKind =
  | 'unauthorized'
  | 'unsupported'
  | 'not_found'
  | 'unavailable'
  | 'invalid'
  | 'error';

const STATE_COPY: Record<
  ContentStateKind,
  { icon: LucideIcon; title: string; description: string }
> = {
  unauthorized: {
    icon: Lock,
    title: 'Access denied',
    description:
      'Your account does not hold the content.read permission required to manage website content.',
  },
  unsupported: {
    icon: FileQuestion,
    title: 'Unsupported page',
    description:
      'This content page is not in the supported registry. Only approved pages can be managed here.',
  },
  not_found: {
    icon: Inbox,
    title: 'Content not initialized',
    description:
      'No content page has been initialized for this key yet. Initialization happens explicitly in a later step — visiting this page does not create it.',
  },
  unavailable: {
    icon: Database,
    title: 'Content store unavailable',
    description:
      'The content store could not be reached. This is different from a page that has not been initialized yet.',
  },
  invalid: {
    icon: AlertCircle,
    title: 'Stored content is invalid',
    description:
      'The saved content does not pass validation. No fallback content has been substituted.',
  },
  error: {
    icon: AlertCircle,
    title: 'Unable to load content',
    description: 'An unexpected failure occurred while loading this page. Please try again.',
  },
};

/** Loading skeleton for content routes (Next.js `loading.tsx` boundary). */
export function ContentLoadingSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading content" className="space-y-4">
      <div className="bg-steel-800/60 h-8 w-56 animate-pulse rounded" />
      <div className="border-steel-800 bg-bg-raised space-y-3 rounded-lg border p-5">
        <div className="bg-steel-800/60 h-5 w-40 animate-pulse rounded" />
        <div className="bg-steel-800/60 h-4 w-72 animate-pulse rounded" />
        <div className="bg-steel-800/60 h-4 w-96 max-w-full animate-pulse rounded" />
      </div>
      <div className="border-steel-800 bg-bg-raised space-y-3 rounded-lg border p-5">
        <div className="bg-steel-800/60 h-5 w-48 animate-pulse rounded" />
        <div className="bg-steel-800/60 h-4 w-80 max-w-full animate-pulse rounded" />
      </div>
    </div>
  );
}

export function ContentStatePanel({ kind }: { kind: ContentStateKind }) {
  const copy = STATE_COPY[kind];
  const Icon = copy.icon;
  const isAlert = kind === 'unavailable' || kind === 'invalid' || kind === 'error';
  return (
    <section
      role={isAlert ? 'alert' : undefined}
      aria-label={copy.title}
      className="border-steel-800 bg-bg-raised flex items-start gap-4 rounded-lg border p-6"
    >
      <Icon
        className={
          isAlert ? 'text-danger mt-0.5 h-6 w-6 shrink-0' : 'mt-0.5 h-6 w-6 shrink-0 text-cyan-400'
        }
        aria-hidden
      />
      <div>
        <h2 className="font-display text-steel-50 text-base font-semibold">{copy.title}</h2>
        <p className="text-steel-400 mt-1 max-w-prose text-sm">{copy.description}</p>
      </div>
    </section>
  );
}
