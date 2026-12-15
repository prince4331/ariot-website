import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { loadAdminContentPage } from '@/server/admin/content/admin-content-page-loader';
import { PERMISSIONS, hasPermission } from '@/server/auth/permission-catalog';
import { deriveContentCapabilities } from '@/components/admin/content/content-capabilities';
import { ContentEditorShell } from '@/components/admin/content/content-editor-shell';
import { ContentStatePanel } from '@/components/admin/content/content-states';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Website Content',
  robots: { index: false, follow: false },
};

/**
 * Content editor foundation (CMS04-A). Server component: `content.read` is
 * enforced by the loader (and again by the read service) before any content
 * loads. Unsupported keys, uninitialized pages, unavailable stores, invalid
 * documents, and failures each render an explicit state — never fabricated
 * content. Visiting this page never creates or mutates a ContentPage.
 */
export default async function AdminContentEditorPage({
  params,
}: {
  params: Promise<{ key: string }>;
}) {
  const { key } = await params;
  const result = await loadAdminContentPage(key);

  if (result.kind === 'unauthenticated') redirect('/sign-in');

  if (result.kind === 'ready') {
    return (
      <ContentEditorShell
        dto={result.dto}
        capabilities={deriveContentCapabilities(result.permissions)}
        canBrowseMedia={hasPermission(result.permissions, PERMISSIONS.media.read)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-steel-50 text-2xl font-semibold tracking-tight">
          Website Content
        </h1>
        <p className="text-steel-400 mt-1 font-mono text-xs">{key}</p>
      </div>
      <ContentStatePanel kind={result.kind} />
    </div>
  );
}
