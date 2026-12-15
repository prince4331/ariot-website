/**
 * Permission-aware admin navigation visibility (CMS04-A).
 *
 * Pure helper over the nav configuration: only leaves declaring
 * `hideWithoutPermission` are filtered (e.g. Website Content requires
 * `content.read`); a group left with no leaves is omitted. Visibility is
 * never a security boundary — target pages authorize server-side.
 */

import type { AdminNavEntry } from './admin-nav';

/** True when granted permissions (or the global `*`) satisfy `required`. */
export function hasNavPermission(granted: readonly string[], required: string): boolean {
  return granted.includes('*') || granted.includes(required);
}

/** Entries from `entries` visible to a caller holding `granted` permissions. */
export function visibleAdminNav(
  entries: ReadonlyArray<AdminNavEntry>,
  granted: readonly string[],
): ReadonlyArray<AdminNavEntry> {
  const visible: AdminNavEntry[] = [];
  for (const entry of entries) {
    if (entry.kind === 'link') {
      visible.push(entry);
      continue;
    }
    const items = entry.items.filter(
      (leaf) =>
        !leaf.hideWithoutPermission || hasNavPermission(granted, leaf.hideWithoutPermission),
    );
    if (items.length > 0) visible.push({ ...entry, items });
  }
  return visible;
}
