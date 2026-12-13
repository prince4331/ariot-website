'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

export interface BlogMediaOption {
  id: string;
  filename: string;
  url: string;
  altText: string | null;
}

interface BlogMediaLibraryDrawerProps {
  selectedId?: string | null;
  disabled?: boolean;
  searchLabel?: string;
  onPick: (item: BlogMediaOption) => void;
}

/**
 * Shared public-image media library browser for the Blog Editor.
 * Queries `GET /api/admin/media/search?kind=IMAGE&publicOnly=true`.
 */
export function BlogMediaLibraryDrawer({
  selectedId,
  disabled = false,
  searchLabel = 'Search media library',
  onPick,
}: BlogMediaLibraryDrawerProps) {
  const [items, setItems] = useState<BlogMediaOption[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const cursorRef = useRef<string | null>(null);
  const requestIdRef = useRef(0);

  const load = useCallback(async (search: string, cursor?: string) => {
    setLoading(true);
    setError(null);
    const requestId = ++requestIdRef.current;
    const params = new URLSearchParams({ kind: 'IMAGE', publicOnly: 'true', limit: '24' });
    if (search) params.set('q', search);
    if (cursor) params.set('cursor', cursor);

    try {
      const res = await fetch(`/api/admin/media/search?${params.toString()}`, {
        headers: { Accept: 'application/json' },
      });
      const data = await res.json();
      if (requestId !== requestIdRef.current) return;
      if (!res.ok || data.ok !== true) {
        setError(data.message ?? 'Media library unavailable.');
        return;
      }
      const fresh: BlogMediaOption[] = (data.items ?? []).map(
        (item: { id: string; filename: string; url: string; altText: string | null }) => ({
          id: item.id,
          filename: item.filename,
          url: item.url,
          altText: item.altText,
        }),
      );
      setItems((prev) => (cursor ? [...prev, ...fresh] : fresh));
      setHasMore(Boolean(data.nextCursor));
      cursorRef.current = data.nextCursor ?? null;
    } catch {
      if (requestId === requestIdRef.current) setError('Media library unavailable.');
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void load(query, undefined), 250);
    return () => clearTimeout(timer);
  }, [query, load]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Search className="text-steel-500 h-4 w-4 shrink-0" aria-hidden />
        <input
          type="search"
          value={query}
          disabled={disabled}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search public images…"
          aria-label={searchLabel}
          className="border-steel-700 bg-bg-base text-steel-100 placeholder:text-steel-600 h-8 w-full rounded border px-2.5 text-xs focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
        />
      </div>

      {error ? (
        <p className="text-danger py-2 text-center text-xs">{error}</p>
      ) : items.length === 0 && !loading ? (
        <p className="text-steel-500 py-2 text-center text-xs">No public images found.</p>
      ) : (
        <>
          <ul className="grid max-h-48 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
            {items.map((item) => {
              const selected = item.id === selectedId;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onPick(item)}
                    aria-label={item.altText ?? item.filename}
                    aria-pressed={selected}
                    title={item.altText ?? item.filename}
                    className={cn(
                      'border-steel-700 bg-bg-base group relative flex aspect-video w-full items-center justify-center overflow-hidden rounded border transition-colors',
                      'focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none',
                      selected
                        ? 'border-cyan-400 ring-2 ring-cyan-400/30'
                        : 'hover:border-steel-500',
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.url}
                      alt={item.altText ?? item.filename}
                      className="h-full w-full object-contain"
                      loading="lazy"
                    />
                    {selected && (
                      <span className="text-bg-base absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-cyan-400">
                        <Check className="h-2.5 w-2.5" aria-hidden />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          {hasMore && (
            <button
              type="button"
              disabled={disabled || loading}
              onClick={() => void load(query, cursorRef.current ?? undefined)}
              className="text-steel-400 hover:text-steel-200 w-full text-center text-xs focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
            >
              {loading ? 'Loading…' : 'Load more'}
            </button>
          )}
        </>
      )}
    </div>
  );
}
