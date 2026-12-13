import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthenticationError, AuthorizationError } from '@/server/auth/errors';
import { listSubscribers } from '@/server/admin/newsletter/read';
import { subscriberQuerySchema } from '@/server/admin/newsletter/query';
import { SubscribersView } from '@/components/admin/newsletter/subscribers-view';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Subscribers', robots: { index: false, follow: false } };

export default async function SubscribersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const parsed = subscriberQuerySchema.safeParse(await searchParams);
  if (!parsed.success) redirect('/admin/subscribers');
  let result: Awaited<ReturnType<typeof listSubscribers>>;
  try {
    result = await listSubscribers(parsed.data);
  } catch (error) {
    if (error instanceof AuthenticationError) redirect('/sign-in');
    if (error instanceof AuthorizationError)
      return (
        <p role="alert" className="text-steel-200">
          Access denied. Subscriber information is restricted to super administrators.
        </p>
      );
    return (
      <p role="alert" className="text-steel-200">
        Subscriber information is temporarily unavailable. Please try again.
      </p>
    );
  }
  return <SubscribersView query={parsed.data} result={result} />;
}
