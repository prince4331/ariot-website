import { revalidatePath, revalidateTag } from 'next/cache';
import {
  IMMEDIATE_INVALIDATION,
  PUBLIC_CONTENT_TAG,
  publicContentPageTag,
} from './tagged-cache';

const PUBLIC_CONTENT_PATHS: Record<string, string> = {
  robotics: '/robotics',
};

/**
 * Post-commit public content cache invalidation (CMS05).
 * Must be called ONLY after a publish or unpublish transaction succeeds.
 */
export function invalidatePublicContent(key: string): void {
  revalidateTag(PUBLIC_CONTENT_TAG, IMMEDIATE_INVALIDATION);
  revalidateTag(publicContentPageTag(key), IMMEDIATE_INVALIDATION);
  const path = PUBLIC_CONTENT_PATHS[key];
  if (path) {
    revalidatePath(path, 'page');
  }
}
