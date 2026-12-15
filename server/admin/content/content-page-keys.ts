/**
 * Allowlist of admin-editable marketing page keys (CMS03-B1).
 *
 * Only keys listed here are addressable by the content read service. Adding a
 * page is an explicit code change — arbitrary client-supplied keys are never
 * accepted, so the repository can only ever query an approved page identity.
 */

export const SUPPORTED_CONTENT_PAGE_KEYS = ['robotics'] as const;

export type ContentPageKey = (typeof SUPPORTED_CONTENT_PAGE_KEYS)[number];

export function isSupportedContentPageKey(value: string): value is ContentPageKey {
  return (SUPPORTED_CONTENT_PAGE_KEYS as readonly string[]).includes(value);
}
