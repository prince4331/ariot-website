'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useMediaUpload } from '@/features/admin/media/use-media-upload';
import { validateBlogImageFile } from '@/lib/blog/markdown-images';
import { BlogMediaLibraryDrawer } from './blog-media-library-drawer';

interface MediaPickerProps {
  selectedId: string | null;
  selectedUrl: string | null;
  onSelect: (mediaId: string | null, mediaUrl?: string | null) => void;
  onUploadingChange?: (uploading: boolean) => void;
  disabled?: boolean;
  canUploadMedia?: boolean;
  canReadMedia?: boolean;
  label?: string;
}

export function MediaPicker({
  selectedId,
  selectedUrl,
  onSelect,
  onUploadingChange,
  disabled = false,
  canUploadMedia = true,
  canReadMedia = true,
  label = 'Cover image',
}: MediaPickerProps) {
  const [open, setOpen] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastFileRef = useRef<File | null>(null);
  const handledAssetIdRef = useRef<string | null>(null);

  const {
    phase,
    progress,
    error: uploadError,
    asset,
    fileName,
    uploadFile,
    reset,
  } = useMediaUpload();
  const isUploading = phase === 'initiating' || phase === 'uploading' || phase === 'completing';

  useEffect(() => {
    onUploadingChange?.(isUploading);
  }, [isUploading, onUploadingChange]);

  useEffect(() => {
    if (phase === 'done' && asset && handledAssetIdRef.current !== asset.id) {
      handledAssetIdRef.current = asset.id;
      onSelect(asset.id, asset.url);
      lastFileRef.current = null;
      reset();
    }
  }, [phase, asset, onSelect, reset]);

  const startUpload = useCallback(
    (file: File | undefined) => {
      if (!file || disabled || !canUploadMedia || isUploading) return;
      setLocalError(null);
      const check = validateBlogImageFile(file);
      if (!check.ok) {
        setLocalError(check.message);
        return;
      }
      lastFileRef.current = file;
      handledAssetIdRef.current = null;
      uploadFile(file);
      if (fileInputRef.current) fileInputRef.current.value = '';
    },
    [disabled, canUploadMedia, isUploading, uploadFile],
  );

  const handleRetry = useCallback(() => {
    const file = lastFileRef.current;
    reset();
    setLocalError(null);
    if (file && !disabled && canUploadMedia) {
      handledAssetIdRef.current = null;
      uploadFile(file);
    }
  }, [reset, disabled, canUploadMedia, uploadFile]);

  const activeError = localError ?? (phase === 'error' ? uploadError : null);

  return (
    <div className="space-y-3">
      <label className="text-steel-200 block text-sm font-medium">{label}</label>

      <div className="border-steel-700 bg-bg-base relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-md border">
        {selectedUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={selectedUrl}
            alt="Selected cover preview"
            className="h-full w-full object-contain"
          />
        ) : (
          <div className="text-steel-600 flex flex-col items-center gap-1.5 text-xs">
            <ImageIcon className="h-6 w-6" aria-hidden />
            <span>No cover selected</span>
          </div>
        )}
      </div>

      {!disabled && canUploadMedia && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isUploading) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            startUpload(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            'rounded-md border border-dashed p-3 text-center transition-colors duration-200',
            isDragging
              ? 'border-cyan-400 bg-cyan-400/10'
              : 'border-steel-700 bg-bg-base/60 hover:border-steel-500',
          )}
        >
          {isUploading ? (
            <div className="space-y-2 py-1">
              <div className="text-steel-300 flex items-center justify-center gap-2 text-xs">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" aria-hidden />
                <span className="truncate">
                  {phase === 'initiating' && 'Preparing upload…'}
                  {phase === 'uploading' && `Uploading ${fileName ?? 'image'} (${progress}%)`}
                  {phase === 'completing' && 'Finalizing…'}
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Cover image upload progress"
                className="bg-steel-800 h-1.5 w-full overflow-hidden rounded-full"
              >
                <div
                  className="h-full rounded-full bg-cyan-400 transition-[width] duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1.5">
              <label className="text-steel-200 inline-flex cursor-pointer items-center gap-1.5 rounded text-xs font-medium focus-within:ring-2 focus-within:ring-cyan-400 hover:text-cyan-300">
                <Upload className="h-3.5 w-3.5" aria-hidden />
                <span>{selectedId ? 'Upload replacement cover' : 'Upload cover image'}</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  disabled={disabled || isUploading}
                  onChange={(e) => startUpload(e.target.files?.[0])}
                  className="sr-only"
                />
              </label>
              <p className="text-steel-500 text-[11px]">
                Drag &amp; drop or click · JPEG, PNG, WebP, AVIF · max 10 MB
              </p>
            </div>
          )}
        </div>
      )}

      {!disabled && !canUploadMedia && (
        <p className="text-steel-500 text-xs">You do not have permission to upload media.</p>
      )}

      {activeError && (
        <div
          role="alert"
          className="border-danger/30 bg-danger/10 text-danger flex items-start justify-between gap-2 rounded-md border px-2.5 py-2 text-xs"
        >
          <span className="flex items-start gap-1.5">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>{activeError}</span>
          </span>
          <button
            type="button"
            onClick={handleRetry}
            className="text-steel-100 inline-flex shrink-0 items-center gap-1 font-medium underline hover:text-cyan-300 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
          >
            <RefreshCw className="h-3 w-3" aria-hidden />
            Retry
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {canReadMedia ? (
          <button
            type="button"
            disabled={disabled || isUploading}
            onClick={() => setOpen((v) => !v)}
            className="border-steel-700 bg-bg-elevated text-steel-200 inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors duration-200 hover:border-cyan-400 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Search className="h-3.5 w-3.5" aria-hidden />
            {selectedId ? 'Replace from library' : 'Choose from library'}
          </button>
        ) : (
          <p className="text-steel-500 text-xs">Media library access requires media.read.</p>
        )}

        {selectedId && (
          <button
            type="button"
            disabled={disabled || isUploading}
            onClick={() => onSelect(null, null)}
            className="text-steel-400 hover:text-steel-200 inline-flex items-center gap-1 rounded px-2 py-1 text-xs focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X className="h-3 w-3" aria-hidden />
            Remove cover
          </button>
        )}
      </div>

      {open && canReadMedia && (
        <div className="border-steel-800 bg-bg-elevated rounded-md border p-3">
          <BlogMediaLibraryDrawer
            selectedId={selectedId}
            disabled={disabled}
            searchLabel="Search cover media library"
            onPick={(item) => {
              onSelect(item.id, item.url);
              setOpen(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
