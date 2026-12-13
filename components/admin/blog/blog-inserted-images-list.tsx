'use client';

import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import {
  removeMarkdownImageAt,
  updateMarkdownImageAt,
  type ParsedMarkdownImage,
} from '@/lib/blog/markdown-images';

interface BlogInsertedImagesListProps {
  images: ParsedMarkdownImage[];
  onStartReplace: (target: ParsedMarkdownImage) => void;
  onUpdateBody: (updater: (prevBody: string) => string) => void;
}

export function BlogInsertedImagesList({
  images,
  onStartReplace,
  onUpdateBody,
}: BlogInsertedImagesListProps) {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editAlt, setEditAlt] = useState('');
  const [editCaption, setEditCaption] = useState('');

  if (images.length === 0) return null;

  return (
    <ul className="border-steel-800 bg-bg-elevated divide-steel-800 divide-y rounded-md border">
      {images.map((img) => {
        const isEditing = editingIndex === img.index;
        return (
          <li key={`${img.startOffset}-${img.url}`} className="space-y-2 p-2.5 text-xs">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={img.url}
                alt={img.altText || 'Inserted image'}
                className="border-steel-700 bg-bg-base h-10 w-16 shrink-0 rounded border object-contain"
              />
              <div className="min-w-0 flex-1">
                <p className="text-steel-200 truncate font-medium">
                  {img.altText || '(No alt text)'}
                </p>
                {img.caption && <p className="text-steel-400 truncate italic">{img.caption}</p>}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditingIndex(isEditing ? null : img.index);
                    setEditAlt(img.altText);
                    setEditCaption(img.caption);
                  }}
                  className="text-steel-300 inline-flex items-center gap-1 rounded px-2 py-1 hover:text-cyan-300"
                >
                  <Pencil className="h-3 w-3" aria-hidden />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => onStartReplace(img)}
                  className="text-steel-300 rounded px-2 py-1 hover:text-cyan-300"
                >
                  Replace
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateBody((prev) => removeMarkdownImageAt(prev, img))}
                  className="text-danger inline-flex items-center gap-1 rounded px-2 py-1 hover:underline"
                  aria-label={`Remove image ${img.index + 1}`}
                >
                  <Trash2 className="h-3 w-3" aria-hidden />
                  Remove
                </button>
              </div>
            </div>

            {isEditing && (
              <div className="grid gap-2 pt-1 sm:grid-cols-2">
                <input
                  type="text"
                  value={editAlt}
                  onChange={(e) => setEditAlt(e.target.value)}
                  placeholder="Alt text"
                  aria-label="Edit alt text"
                  className="border-steel-700 bg-bg-base text-steel-100 h-8 rounded border px-2 text-xs"
                />
                <input
                  type="text"
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  placeholder="Optional caption"
                  aria-label="Edit caption"
                  className="border-steel-700 bg-bg-base text-steel-100 h-8 rounded border px-2 text-xs"
                />
                <div className="sm:col-span-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateBody((prev) =>
                        updateMarkdownImageAt(prev, img, {
                          url: img.url,
                          altText: editAlt,
                          caption: editCaption,
                        }),
                      );
                      setEditingIndex(null);
                    }}
                    className="text-bg-base rounded bg-cyan-400 px-3 py-1 text-xs font-semibold hover:bg-cyan-300"
                  >
                    Apply
                  </button>
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
