import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SUPPORTED_CONTENT_PAGE_KEYS } from '@/server/admin/content/content-page-keys';
import { loadAdminContentPage } from '@/server/admin/content/admin-content-page-loader';
import { ContentOverviewRow } from '@/components/admin/content/content-overview';
import { ContentStatePanel } from '@/components/admin/content/content-states';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Website Content',
  robots: { index: false, follow: false },
};

/**
 * Website Content overview (CMS04-A). Server component: requires
 * `content.read` via the loader before any content is read, then lists
 * exactly the supported page-key registry — never arbitrary database keys.
 * Loading this page performs no mutations.
 */
export default async function AdminContentOverviewPage() {
  const results = await Promise.all(
    SUPPORTED_CONTENT_PAGE_KEYS.map(async (key) => ({
      key,
      result: await loadAdminContentPage(key),
    })),
  );

  const first = results[0]?.result;
  if (first?.kind === 'unauthenticated') redirect('/sign-in');
  if (first?.kind === 'unauthorized') {
    return (
      <div className="space-y-6">
        <PageHeading />
        <ContentStatePanel kind="unauthorized" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeading />
      <p className="text-steel-400 max-w-prose text-sm">
        Manage the public marketing pages served by ARIOT. Publishing, editing, and restoration
        controls arrive in later steps; this overview shows the live saved state of each page.
      </p>
      <div className="space-y-4">
        {results.map(({ key, result }) => (
          <ContentOverviewRow key={key} pageKey={key} result={result} />
        ))}
      </div>
    </div>
  );
}

function PageHeading() {
  return (
    <div>
      <h1 className="font-display text-steel-50 text-2xl font-semibold tracking-tight">
        Website Content
      </h1>
      <p className="text-steel-400 mt-1 text-sm">
        Supported public pages and their current publication state.
      </p>
    </div>
  );
}
