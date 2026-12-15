import type { ContentPageReadDto } from '@/server/admin/content/content-read-types';
import {
  createContentLifecycleController,
  type ContentLifecycleApi,
} from '@/components/admin/content/content-lifecycle-controller';
import type { EditorLifecycleState } from '@/components/admin/content/content-editor-operations';
import { ROLE_PERMISSION_SETS } from '@/server/auth/permission-catalog';
import { deriveContentCapabilities } from '@/components/admin/content/content-capabilities';
import { validDocument } from './robotics-content-fixtures.ts';

export const T1 = '2026-01-01T00:00:00.000Z';
export const T2 = '2026-02-01T00:00:00.000Z';
export const T3 = '2026-03-01T00:00:00.000Z';

export interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (err: unknown) => void;
}

export function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

export function docWithHeading(heading: string) {
  const doc = validDocument();
  doc.hero.heading = heading;
  return doc;
}

export function saveOk(updatedAt = T2) {
  return { key: 'robotics', outcome: 'updated' as const, schemaVersion: 1, updatedAt };
}

export function makeDto(overrides: Partial<ContentPageReadDto> = {}): ContentPageReadDto {
  return {
    key: 'robotics',
    status: 'DRAFT',
    schemaVersion: 1,
    draft: validDocument(),
    published: null,
    publishedAt: null,
    updatedAt: T1,
    revisions: [{ revision: 1, publishedAt: T1, publishedBy: null }],
    ...overrides,
  };
}

export function makeCapabilities(roles = ROLE_PERMISSION_SETS.SUPER_ADMIN) {
  const caps = deriveContentCapabilities(roles);
  return {
    canWrite: caps.canWrite,
    canPublish: caps.canPublish,
    canUnpublish: caps.canUnpublish,
    canRestore: caps.canRestore,
  };
}

export function createHarness(
  opts: {
    initialDto?: ContentPageReadDto;
    api?: Partial<ContentLifecycleApi>;
    confirm?: (msg: string) => boolean;
  } = {},
) {
  const states: EditorLifecycleState[] = [];
  let resetCount = 0;

  const defaultApi: ContentLifecycleApi = {
    getContent: async () => opts.initialDto ?? makeDto(),
    saveDraft: async () => ({
      key: 'robotics',
      outcome: 'updated',
      schemaVersion: 1,
      updatedAt: T2,
    }),
    publish: async () => ({
      key: 'robotics',
      status: 'PUBLISHED',
      schemaVersion: 1,
      publishedAt: T2,
      revision: 2,
      updatedAt: T2,
    }),
    unpublish: async () => ({
      key: 'robotics',
      status: 'DRAFT',
      publishedAt: null,
      schemaVersion: 1,
      updatedAt: T2,
    }),
    restore: async () => ({
      key: 'robotics',
      revision: 1,
      status: 'DRAFT',
      publishedAt: null,
      schemaVersion: 1,
      updatedAt: T2,
    }),
    ...opts.api,
  };

  const controller = createContentLifecycleController({
    pageKey: 'robotics',
    initialDto: opts.initialDto ?? makeDto(),
    capabilities: makeCapabilities(),
    readOnly: false,
    api: defaultApi,
    confirm: opts.confirm ?? (() => true),
    onStateChange: (s) => states.push(s),
    onResetKey: () => {
      resetCount += 1;
    },
  });

  return {
    controller,
    states,
    getResetCount: () => resetCount,
  };
}
