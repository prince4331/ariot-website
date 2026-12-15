/**
 * Uploaded-image picker for CMS content (CMS04-B adaptation).
 *
 * Reuses the existing `GET /api/admin/media/search` endpoint (the server
 * requires `media.read`; this component never widens that). Search DTOs
 * carry MIME type but not `isPublic`, so only raster-eligible assets are
 * selectable and public-status verification is explicitly deferred to the
 * publish-time server validator. Search failures never clear an existing
 * CMS reference — selection only happens on an explicit pick.
 */

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { uploadedAssetIssue } from './content-media-reference';

export interface ContentMediaOption {
  id: string;
  filename: string;
  mimeType: string;
  url: string;
  altText: string | null;
}

interface ContentMediaPickerProps {
  selectedId: string | null;
  onSelect: (asset: ContentMediaOption) => void;
  disabled?: boolean;
  canBrowse: boolean;
}

export function ContentMediaPicker({
  selectedId,
  onSelect,
  disabled = false,
  canBrowse,
}: ContentMediaPickerProps) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<ContentMediaOption[]>([]);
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
    const params = new URLSearchParams({ kind: 'IMAGE', limit: '24' });
    if (search) params.set('q', search);
    if (cursor) params.set('cursor', cursor);
    try {
      const res = await fetch(`/api/admin/media/search?${params.toString()}`, {
        headers: { Accept: 'application/json' },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        items?: ContentMediaOption[];
        nextCursor?: string | null;
      };
      if (requestId !== requestIdRef.current) return;
      if (!res.ok || data.ok !== true) {
        setError(
          'Media library unavailable. Your existing image reference is unchanged; bundled static images remain available.',
        );
        return;
      }
      const fresh = data.items ?? [];
      setItems((prev) => (cursor ? [...prev, ...fresh] : fresh));
      setHasMore(Boolean(data.nextCursor));
      cursorRef.current = data.nextCursor ?? null;
    } catch {
      if (requestId === requestIdRef.current) {
        setError('Media library unavailable. Your existing image reference is unchanged.');
      }
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => void load(query, undefined), 300);
    return () => clearTimeout(timer);
  }, [query, open, load]);

  if (!canBrowse) {
    return (
      <p className="text-steel-500 text-xs">
        Browsing the media library requires the media.read permission. Existing uploaded-image
        references are preserved as-is.
      </p>
    );
  }

  return (
    <div>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setOpen((v) => {
            if (v) return false;
            void load('', undefined);
            return true;
          });
        }}
        className="border-steel-700 bg-bg-elevated text-steel-200 inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm transition-colors duration-200 hover:border-cyan-400 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Search className="h-3.5 w-3.5" aria-hidden />
        {open ? 'Close media library' : 'Choose from media library'}
      </button>

      {open && (
        <div className="border-steel-800 bg-bg-elevated mt-3 rounded-md border p-3">
          <label htmlFor="cms-media-search" className="sr-only">
            Search media library
          </label>
          <input
            id="cms-media-search"
            type="search"
            value={query}
            disabled={disabled}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search images…"
            className="border-steel-700 bg-bg-base text-steel-100 placeholder:text-steel-600 mb-3 h-9 w-full rounded-md border px-3 text-sm focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
          />
          {error ? (
            <p role="alert" className="text-danger py-4 text-center text-sm">
              {error}
            </p>
          ) : items.length === 0 && !loading ? (
            <p className="text-steel-500 py-4 text-center text-sm">No images in the library yet.</p>
          ) : (
            <>
              <ul className="grid max-h-56 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
                {items.map((item) => {
                  const issue = uploadedAssetIssue(item);
                  const selected = item.id === selectedId;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        disabled={disabled || issue !== null}
                        onClick={() => onSelect(item)}
                        aria-label={
                          issue ? `${item.filename} — ${issue}` : (item.altText ?? item.filename)
                        }
                        aria-pressed={selected}
                        title={issue ?? item.altText ?? item.filename}
                        className={cn(
                          'border-steel-700 bg-bg-base group relative flex aspect-video w-full items-center justify-center overflow-hidden rounded border transition-colors duration-200',
                          'focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none',
                          issue
                            ? 'cursor-not-allowed opacity-40'
                            : selected
                              ? 'border-cyan-400 ring-2 ring-cyan-400/30'
                              : 'hover:border-steel-500',
                        )}
                      >
                        <span
                          aria-hidden
                          className="h-full w-full bg-contain bg-center bg-no-repeat"
                          style={{ backgroundImage: `url(${item.url})` }}
                        />
                        {selected && (
                          <span className="text-bg-base absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-cyan-400">
                            <Check className="h-3 w-3" aria-hidden />
                          </span>
                        )}
                      </button>
                      {issue && (
                        <span className="text-warning mt-1 block text-[10px]">{issue}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
              {hasMore && (
                <button
                  type="button"
                  disabled={disabled || loading}
                  onClick={() => void load(query, cursorRef.current ?? undefined)}
                  className="text-steel-400 hover:text-steel-200 mt-3 w-full text-center text-xs focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
                >
                  {loading ? 'Loading…' : 'Load more'}
                </button>
              )}
              <p className="text-steel-600 mt-2 text-xs">
                Only raster images (JPEG, PNG, WebP, AVIF) can be selected. Public status is
                verified by the server when publishing.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
