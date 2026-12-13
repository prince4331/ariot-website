'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ImagePlus, Images, Loader2, RefreshCw, Upload, X } from 'lucide-react';
import { useMediaUpload } from '@/features/admin/media/use-media-upload';
import {
  deriveAltFromFilename,
  formatMarkdownImageBlock,
  parseMarkdownImages,
  updateMarkdownImageAt,
  validateBlogImageFile,
  type ParsedMarkdownImage,
} from '@/lib/blog/markdown-images';
import { cn } from '@/lib/utils/cn';
import { BlogInsertedImagesList } from './blog-inserted-images-list';
import { BlogMediaLibraryDrawer, type BlogMediaOption } from './blog-media-library-drawer';

interface BlogImageToolbarProps {
  body: string;
  readOnly: boolean;
  canUploadMedia: boolean;
  canReadMedia: boolean;
  onInsertBlock: (block: string) => void;
  onUpdateBody: (updater: (prevBody: string) => string) => void;
  onUploadingChange?: (uploading: boolean) => void;
}

export function BlogImageToolbar({
  body,
  readOnly,
  canUploadMedia,
  canReadMedia,
  onInsertBlock,
  onUpdateBody,
  onUploadingChange,
}: BlogImageToolbarProps) {
  const [panel, setPanel] = useState<'none' | 'library' | 'manage'>('none');
  const [selectedItem, setSelectedItem] = useState<BlogMediaOption | null>(null);
  const [altInput, setAltInput] = useState('');
  const [captionInput, setCaptionInput] = useState('');
  const [replaceTarget, setReplaceTarget] = useState<ParsedMarkdownImage | null>(null);

  const [queuedTotal, setQueuedTotal] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [failedFile, setFailedFile] = useState<File | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const handledAssetIdRef = useRef<string | null>(null);
  const currentFileRef = useRef<File | null>(null);
  const queueRef = useRef<File[]>([]);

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

  const parsedImages = useMemo(() => parseMarkdownImages(body), [body]);

  const startNextInQueue = useCallback(() => {
    if (readOnly || !canUploadMedia) return;
    const nextFile = queueRef.current.shift();
    if (!nextFile) return;
    currentFileRef.current = nextFile;
    handledAssetIdRef.current = null;
    uploadFile(nextFile);
  }, [readOnly, canUploadMedia, uploadFile]);

  useEffect(() => {
    if (phase !== 'done' || !asset || handledAssetIdRef.current === asset.id) return;
    const completedAsset = asset;
    handledAssetIdRef.current = completedAsset.id;

    const timer = setTimeout(() => {
      const currentFile = currentFileRef.current;
      const defaultAlt =
        completedAsset.altText ||
        (currentFile ? deriveAltFromFilename(currentFile.name) : completedAsset.filename);

      if (replaceTarget) {
        const target = replaceTarget;
        onUpdateBody((prev) =>
          updateMarkdownImageAt(prev, target, {
            url: completedAsset.url,
            altText: target.altText || defaultAlt,
            caption: target.caption || null,
          }),
        );
        setReplaceTarget(null);
      } else {
        onInsertBlock(formatMarkdownImageBlock({ url: completedAsset.url, altText: defaultAlt }));
      }

      currentFileRef.current = null;
      setCompletedCount((c) => c + 1);
      reset();
      startNextInQueue();
    }, 0);

    return () => clearTimeout(timer);
  }, [phase, asset, replaceTarget, onInsertBlock, onUpdateBody, reset, startNextInQueue]);

  useEffect(() => {
    if (phase !== 'error' || !currentFileRef.current) return;
    const failed = currentFileRef.current;
    const timer = setTimeout(() => {
      setFailedFile(failed);
    }, 0);
    return () => clearTimeout(timer);
  }, [phase]);

  const handleFilesSelected = useCallback(
    (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0 || readOnly || !canUploadMedia) return;
      setValidationError(null);
      setFailedFile(null);

      const validFiles: File[] = [];
      const errors: string[] = [];
      for (const file of Array.from(fileList)) {
        const check = validateBlogImageFile(file);
        if (check.ok) validFiles.push(file);
        else errors.push(`${file.name}: ${check.message}`);
      }
      if (errors.length > 0) setValidationError(errors[0]);
      if (validFiles.length > 0) {
        const toQueue = replaceTarget ? [validFiles[0]] : validFiles;
        queueRef.current.push(...toQueue);
        setQueuedTotal((prev) => (isUploading ? prev + toQueue.length : toQueue.length));
        if (!isUploading) {
          setCompletedCount(0);
          startNextInQueue();
        }
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    },
    [readOnly, canUploadMedia, replaceTarget, isUploading, startNextInQueue],
  );

  const handleRetryFailed = useCallback(() => {
    const file = failedFile;
    setFailedFile(null);
    setValidationError(null);
    reset();
    if (file && !readOnly && canUploadMedia) {
      queueRef.current.unshift(file);
      startNextInQueue();
    }
  }, [failedFile, reset, readOnly, canUploadMedia, startNextInQueue]);

  const handleInsertLibraryItem = () => {
    if (!selectedItem || readOnly) return;
    const finalAlt =
      altInput.trim() || selectedItem.altText || deriveAltFromFilename(selectedItem.filename);
    if (replaceTarget) {
      const target = replaceTarget;
      onUpdateBody((prev) =>
        updateMarkdownImageAt(prev, target, {
          url: selectedItem.url,
          altText: finalAlt,
          caption: captionInput.trim() || null,
        }),
      );
      setReplaceTarget(null);
    } else {
      onInsertBlock(
        formatMarkdownImageBlock({
          url: selectedItem.url,
          altText: finalAlt,
          caption: captionInput.trim() || null,
        }),
      );
    }
    setSelectedItem(null);
    setAltInput('');
    setCaptionInput('');
    setPanel('none');
  };

  const activeError = validationError ?? (phase === 'error' ? uploadError : null);

  return (
    <div className="border-steel-800 bg-bg-base/70 mb-2 space-y-3 rounded-md border p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label
            className={cn(
              'border-steel-700 bg-bg-elevated text-steel-200 inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors',
              readOnly || !canUploadMedia
                ? 'cursor-not-allowed opacity-40'
                : 'cursor-pointer focus-within:ring-2 focus-within:ring-cyan-400 hover:border-cyan-400',
            )}
          >
            <Upload className="h-3.5 w-3.5" aria-hidden />
            <span>{replaceTarget ? 'Upload replacement' : 'Upload image(s)'}</span>
            <input
              ref={fileInputRef}
              type="file"
              multiple={!replaceTarget}
              accept="image/jpeg,image/png,image/webp,image/avif"
              disabled={readOnly || !canUploadMedia}
              onChange={(e) => handleFilesSelected(e.target.files)}
              className="sr-only"
            />
          </label>

          {canReadMedia && (
            <button
              type="button"
              disabled={readOnly}
              onClick={() => setPanel((p) => (p === 'library' ? 'none' : 'library'))}
              className="border-steel-700 bg-bg-elevated text-steel-200 inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors hover:border-cyan-400 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ImagePlus className="h-3.5 w-3.5" aria-hidden />
              Choose from library
            </button>
          )}

          {parsedImages.length > 0 && (
            <button
              type="button"
              disabled={readOnly}
              onClick={() => setPanel((p) => (p === 'manage' ? 'none' : 'manage'))}
              className="border-steel-700 bg-bg-elevated text-steel-300 inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors hover:border-cyan-400 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Images className="h-3.5 w-3.5" aria-hidden />
              Inserted images ({parsedImages.length})
            </button>
          )}
        </div>

        {replaceTarget && (
          <button
            type="button"
            onClick={() => setReplaceTarget(null)}
            className="text-steel-400 hover:text-steel-200 inline-flex items-center gap-1 text-xs"
          >
            <X className="h-3 w-3" aria-hidden />
            Cancel replace
          </button>
        )}
      </div>

      {(phase === 'initiating' || phase === 'uploading' || phase === 'completing') && (
        <div className="space-y-1.5">
          <div className="text-steel-300 flex items-center gap-2 text-xs">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" aria-hidden />
            <span>
              Uploading {queuedTotal > 1 ? `${completedCount + 1} of ${queuedTotal}: ` : ''}
              {fileName ?? 'image'} ({progress}%)
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Inline image upload progress"
            className="bg-steel-800 h-1.5 w-full overflow-hidden rounded-full"
          >
            <div
              className="h-full rounded-full bg-cyan-400 transition-[width] duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {activeError && (
        <div
          role="alert"
          className="border-danger/30 bg-danger/10 text-danger flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs"
        >
          <span className="flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {activeError}
          </span>
          {failedFile && (
            <button
              type="button"
              onClick={handleRetryFailed}
              className="text-steel-100 inline-flex items-center gap-1 font-medium underline hover:text-cyan-300"
            >
              <RefreshCw className="h-3 w-3" aria-hidden />
              Retry
            </button>
          )}
        </div>
      )}

      {panel === 'library' && canReadMedia && (
        <div className="border-steel-800 bg-bg-elevated space-y-3 rounded-md border p-3">
          <BlogMediaLibraryDrawer
            selectedId={selectedItem?.id ?? null}
            disabled={readOnly}
            searchLabel="Search inline media library"
            onPick={(item) => {
              setSelectedItem(item);
              setAltInput(item.altText ?? deriveAltFromFilename(item.filename));
              setCaptionInput('');
            }}
          />
          {selectedItem && (
            <div className="border-steel-800 grid gap-2 border-t pt-3 sm:grid-cols-2">
              <input
                type="text"
                value={altInput}
                onChange={(e) => setAltInput(e.target.value)}
                placeholder="Alt text (accessibility)"
                aria-label="Image alt text"
                className="border-steel-700 bg-bg-base text-steel-100 h-8 rounded border px-2.5 text-xs focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
              />
              <input
                type="text"
                value={captionInput}
                onChange={(e) => setCaptionInput(e.target.value)}
                placeholder="Optional caption"
                aria-label="Image caption"
                className="border-steel-700 bg-bg-base text-steel-100 h-8 rounded border px-2.5 text-xs focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
              />
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={handleInsertLibraryItem}
                  className="text-bg-base rounded bg-cyan-400 px-3 py-1.5 text-xs font-semibold hover:bg-cyan-300"
                >
                  {replaceTarget ? 'Replace image' : 'Insert at cursor'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {panel === 'manage' && (
        <BlogInsertedImagesList
          images={parsedImages}
          onStartReplace={(img) => {
            setReplaceTarget(img);
            setPanel('library');
          }}
          onUpdateBody={onUpdateBody}
        />
      )}
    </div>
  );
}
