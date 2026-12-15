/**
 * CMS image-reference field (CMS04-B): bundled static image OR uploaded
 * MediaAsset, both with required descriptive alt text and optional caption.
 * No arbitrary external URLs or filesystem paths are accepted — static
 * choices come only from the approved bundled list.
 */

'use client';

import { useId, useState } from 'react';
import type { ContentMedia } from '@/lib/content/robotics-content-schema';
import { APPROVED_STATIC_IMAGE_SRCS } from './content-static-images';
import { canSwitchMediaKind } from './content-media-reference';
import { ContentMediaPicker } from './content-media-picker';
import { OptionalTextField, TextField } from './content-editor-fields';

interface ContentMediaFieldProps {
  label: string;
  value: ContentMedia;
  onChange: (next: ContentMedia) => void;
  disabled?: boolean;
  canBrowseMedia: boolean;
  /** Dot-path prefix for validation errors, e.g. `hero.image`. */
  pathPrefix: string;
  errorsFor: (path: string) => string[] | undefined;
}

export function ContentMediaField({
  label,
  value,
  onChange,
  disabled = false,
  canBrowseMedia,
  pathPrefix,
  errorsFor,
}: ContentMediaFieldProps) {
  const id = useId();
  const alt = value.alt;
  const caption = value.caption;
  // Transient picker metadata for display only — never serialized into the document.
  const [pickedInfo, setPickedInfo] = useState<{
    id: string;
    filename: string;
    mimeType: string;
    url: string;
  } | null>(null);
  // Without media.read, never switch a static ref to an empty uploaded ref.
  const kindSwitchDisabled = disabled || !canSwitchMediaKind(value.kind, canBrowseMedia);

  const setKind = (kind: ContentMedia['kind']) => {
    if (kind === value.kind) return;
    if (kind === 'static') {
      onChange({ kind: 'static', src: APPROVED_STATIC_IMAGE_SRCS[0] ?? '', alt, caption });
    } else {
      if (!canBrowseMedia) return;
      onChange({ kind: 'media-asset', mediaId: '', alt, caption });
    }
  };

  const withAlt = (nextAlt: string): ContentMedia =>
    value.kind === 'static' ? { ...value, alt: nextAlt } : { ...value, alt: nextAlt };
  const withCaption = (nextCaption: string | undefined): ContentMedia =>
    nextCaption === undefined
      ? value.kind === 'static'
        ? { kind: 'static', src: value.src, alt }
        : { kind: 'media-asset', mediaId: value.mediaId, alt }
      : value.kind === 'static'
        ? { ...value, caption: nextCaption }
        : { ...value, caption: nextCaption };

  return (
    <fieldset className="border-steel-800 bg-bg-base space-y-3 rounded-md border p-3">
      <legend className="text-steel-200 px-1 text-sm font-medium">{label}</legend>

      <div>
        <label htmlFor={`${id}-kind`} className="text-steel-300 mb-1.5 block text-sm">
          Image source
        </label>
        <select
          id={`${id}-kind`}
          value={value.kind}
          disabled={kindSwitchDisabled}
          onChange={(e) => setKind(e.target.value as ContentMedia['kind'])}
          className="border-steel-700 bg-bg-elevated text-steel-100 w-full appearance-none rounded-md border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        >
          <option value="static">Bundled static image</option>
          <option value="media-asset">Uploaded media library image</option>
        </select>
        {!canBrowseMedia && value.kind === 'static' && (
          <p className="text-steel-500 mt-1 text-xs">
            Switching to an uploaded image requires browsing the media library (media.read), which
            your account does not hold. The bundled reference stays intact.
          </p>
        )}
      </div>

      {value.kind === 'static' ? (
        <div>
          <label htmlFor={`${id}-src`} className="text-steel-300 mb-1.5 block text-sm">
            Bundled image
          </label>
          <select
            id={`${id}-src`}
            value={value.src}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, src: e.target.value })}
            className="border-steel-700 bg-bg-elevated text-steel-100 w-full appearance-none rounded-md border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          >
            {APPROVED_STATIC_IMAGE_SRCS.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
            {!APPROVED_STATIC_IMAGE_SRCS.includes(value.src) && (
              <option value={value.src}>{value.src} (not in approved list)</option>
            )}
          </select>
          {value.src && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={value.src}
              alt=""
              className="border-steel-700 mt-2 h-24 w-auto rounded-md border object-contain"
            />
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-steel-400 text-sm">
            Media reference:{' '}
            <code className="text-steel-200 font-mono text-xs">
              {value.mediaId || '(none selected)'}
            </code>
          </p>
          {pickedInfo && pickedInfo.id === value.mediaId && (
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pickedInfo.url}
                alt=""
                className="border-steel-700 h-14 w-auto rounded-md border object-contain"
              />
              <p className="text-steel-400 text-xs">
                {pickedInfo.filename} · {pickedInfo.mimeType}
                <br />
                Public visibility is confirmed by the server at publish time.
              </p>
            </div>
          )}
          <ContentMediaPicker
            selectedId={value.mediaId || null}
            disabled={disabled}
            canBrowse={canBrowseMedia}
            onSelect={(asset) => {
              setPickedInfo(asset);
              onChange({
                kind: 'media-asset',
                mediaId: asset.id,
                alt: alt || asset.altText || '',
                caption,
              });
            }}
          />
          <p className="text-steel-600 text-xs">
            Public status is verified by the server at publish time; ineligible files are identified
            in the picker.
          </p>
        </div>
      )}

      <TextField
        label="Alt text"
        required
        multiline
        rows={2}
        value={alt}
        disabled={disabled}
        help="Describe the image for people who cannot see it (at least 10 characters)."
        errors={errorsFor(`${pathPrefix}.alt`)}
        onChange={(next) => onChange(withAlt(next))}
      />
      <OptionalTextField
        label="Caption"
        value={caption}
        disabled={disabled}
        errors={errorsFor(`${pathPrefix}.caption`)}
        onChange={(next) => onChange(withCaption(next))}
      />
    </fieldset>
  );
}
