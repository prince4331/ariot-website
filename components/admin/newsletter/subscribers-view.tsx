import Link from 'next/link';
import { Download, Mail } from 'lucide-react';
import {
  PAGE_SIZE,
  subscriberUrl,
  type SubscriberQuery,
  type SubscriberRow,
} from '@/server/admin/newsletter/query';

const inputClass =
  'border-steel-700 bg-bg-base text-steel-100 rounded-md border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none';
const buttonClass =
  'border-steel-700 text-steel-100 hover:border-cyan-400 inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none';

interface Props {
  query: SubscriberQuery;
  result: {
    total: number;
    monthly: number;
    matching: number;
    page: number;
    pages: number;
    items: SubscriberRow[];
  };
}

export function SubscribersView({ query, result }: Props) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-steel-50 text-2xl font-semibold">
            Newsletter Subscribers
          </h1>
          <p className="text-steel-400 mt-1 text-sm">
            Collected subscription requests. Email verification and campaigns are not enabled yet.
          </p>
        </div>
        <a href={`/api/admin/subscribers/export?${subscriberUrl(query)}`} className={buttonClass}>
          <Download className="h-4 w-4" aria-hidden /> Export filtered CSV
        </a>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          ['Total collected', result.total],
          ['New this month (UTC)', result.monthly],
        ].map(([label, count]) => (
          <div key={label} className="border-steel-800 bg-bg-raised rounded-lg border p-5">
            <p className="text-steel-400 text-sm">{label}</p>
            <p className="text-steel-50 mt-2 text-3xl font-semibold tabular-nums">{count}</p>
          </div>
        ))}
      </div>
      <form
        action="/admin/subscribers"
        method="get"
        className="border-steel-800 bg-bg-raised flex flex-wrap items-end gap-3 rounded-lg border p-4"
      >
        <label className="text-steel-300 flex min-w-48 flex-1 flex-col gap-1 text-sm">
          Email search
          <input
            className={inputClass}
            name="q"
            defaultValue={query.q}
            maxLength={254}
            placeholder="Search email"
          />
        </label>
        <label className="text-steel-300 flex flex-col gap-1 text-sm">
          Status
          <select className={inputClass} name="status" defaultValue={query.status}>
            <option value="ALL">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="UNSUBSCRIBED">Unsubscribed</option>
          </select>
        </label>
        <label className="text-steel-300 flex flex-col gap-1 text-sm">
          Source
          <select className={inputClass} name="source" defaultValue={query.source}>
            <option value="ALL">All sources</option>
            <option value="footer">Footer</option>
            <option value="blog">Blog</option>
            <option value="other">Other</option>
          </select>
        </label>
        <button className={buttonClass} type="submit">
          Apply filters
        </button>
        <Link className={buttonClass} href="/admin/subscribers">
          Clear
        </Link>
      </form>
      <section
        aria-label="Subscriber records"
        className="border-steel-800 bg-bg-raised overflow-hidden rounded-lg border"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-bg-elevated text-steel-300">
              <tr>
                {['Email', 'Source', 'Status', 'Subscribed (UTC)'].map((h) => (
                  <th key={h} scope="col" className="px-4 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="text-steel-200">
              {result.items.map((row) => (
                <tr key={row.id} className="border-steel-800 border-t">
                  <td className="px-4 py-3 break-all">{row.email}</td>
                  <td className="px-4 py-3">{row.source || 'Unknown'}</td>
                  <td className="px-4 py-3">
                    {row.status === 'PENDING'
                      ? 'Pending verification'
                      : row.status === 'CONFIRMED'
                        ? 'Confirmed'
                        : 'Unsubscribed'}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <time dateTime={row.createdAt.toISOString()}>
                      {row.createdAt.toISOString().slice(0, 16).replace('T', ' ')}
                    </time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!result.items.length && (
          <div className="text-steel-400 flex flex-col items-center gap-2 p-10 text-sm">
            <Mail className="h-6 w-6" aria-hidden /> No matching subscribers.
          </div>
        )}
        <div className="border-steel-800 flex flex-wrap items-center justify-between gap-3 border-t p-4 text-sm">
          <p className="text-steel-400">
            {result.matching ? (result.page - 1) * PAGE_SIZE + 1 : 0}–
            {Math.min(result.page * PAGE_SIZE, result.matching)} of {result.matching} · Page{' '}
            {result.page} of {result.pages}
          </p>
          <div className="flex gap-2">
            {result.page > 1 && (
              <Link
                className={buttonClass}
                href={`/admin/subscribers?${subscriberUrl(query, result.page - 1)}`}
              >
                Previous
              </Link>
            )}
            {result.page < result.pages && (
              <Link
                className={buttonClass}
                href={`/admin/subscribers?${subscriberUrl(query, result.page + 1)}`}
              >
                Next
              </Link>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
