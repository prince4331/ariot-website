/**
 * Lifecycle hook for the CMS editor (CMS04-C-R): delegates all state
 * orchestration and single-flight locking to `createContentLifecycleController`.
 */

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { RoboticsContent } from '@/lib/content/robotics-content-schema';
import type { ContentPageReadDto } from '@/server/admin/content/content-read-types';
import { validateEditorDocument, type EditorSectionId } from './content-editor-state';
import {
  createEditorLifecycleState,
  isDirty,
  type EditorLifecycleState,
  type OperationContext,
} from './content-editor-operations';
import { createContentLifecycleController } from './content-lifecycle-controller';
import { contentApiClient } from './content-api-client';
import { useUnsavedNavigationGuard } from './use-unsaved-navigation-guard';
import type { ContentCapabilities } from './content-capabilities';

interface UseContentLifecycleArgs {
  pageKey: string;
  initialDto: ContentPageReadDto;
  capabilities: ContentCapabilities;
  readOnly: boolean;
}

export function useContentLifecycle({
  pageKey,
  initialDto,
  capabilities,
  readOnly,
}: UseContentLifecycleArgs) {
  const [state, setState] = useState<EditorLifecycleState>(() =>
    createEditorLifecycleState(initialDto),
  );
  const [resetKey, setResetKey] = useState(0);

  const initialDtoRef = useRef(initialDto);
  const controllerRef = useRef<ReturnType<typeof createContentLifecycleController> | null>(null);

  const caps = useMemo(
    () => ({
      canWrite: capabilities.canWrite,
      canPublish: capabilities.canPublish,
      canUnpublish: capabilities.canUnpublish,
      canRestore: capabilities.canRestore,
    }),
    [
      capabilities.canWrite,
      capabilities.canPublish,
      capabilities.canUnpublish,
      capabilities.canRestore,
    ],
  );

  useEffect(() => {
    initialDtoRef.current = initialDto;
  }, [initialDto]);

  useEffect(() => {
    const controller = createContentLifecycleController({
      pageKey,
      initialDto: initialDtoRef.current,
      capabilities: caps,
      readOnly,
      api: contentApiClient,
      confirm: (msg) => window.confirm(msg),
      onStateChange: setState,
      onResetKey: () => setResetKey((k) => k + 1),
    });
    controllerRef.current = controller;
    setState(controller.getState());
    void controller.loadInitialRevisions();

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
    // Recreate controller only when pageKey changes or on unmount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageKey]);

  useEffect(() => {
    controllerRef.current?.syncContext(caps, readOnly);
  }, [caps, readOnly]);

  const dirty = isDirty(state);
  const busy = state.operation !== null;
  const validation = validateEditorDocument(state.current);
  useUnsavedNavigationGuard(dirty, busy);

  const ctx: OperationContext = {
    capabilities: caps,
    valid: validation.valid,
    readOnly,
  };

  return {
    state,
    dirty,
    busy,
    validation,
    ctx,
    resetKey,
    save: () => controllerRef.current?.save() ?? Promise.resolve(),
    publish: () => controllerRef.current?.publish() ?? Promise.resolve(),
    unpublish: () => controllerRef.current?.unpublish() ?? Promise.resolve(),
    restore: (revision: number) => controllerRef.current?.restore(revision) ?? Promise.resolve(),
    retryRefresh: () => controllerRef.current?.retryRefresh() ?? Promise.resolve(),
    retryCacheRevalidation: () =>
      controllerRef.current?.retryCacheRevalidation() ?? Promise.resolve(),
    reloadSaved: () => controllerRef.current?.reloadSaved() ?? Promise.resolve(),
    reset: () => controllerRef.current?.reset(),
    updateSection: <K extends EditorSectionId>(section: K, value: RoboticsContent[K]) => {
      controllerRef.current?.updateSection(section, value);
    },
  };
}
