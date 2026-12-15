/**
 * Permission-derived CMS editor capabilities (CMS04-A).
 *
 * Pure mapping from server-resolved permission keys to editor capabilities.
 * Derived ONLY from actual permissions — never from role names — so custom
 * grants behave correctly. This is presentation state; every mutation still
 * enforces authorization server-side in its service.
 */

import { PERMISSIONS, hasAllPermissions, hasPermission } from '@/server/auth/permission-catalog';

export interface ContentCapabilities {
  canRead: boolean;
  canWrite: boolean;
  /** Publication (`content.publish`) governs BOTH publish and unpublish. */
  canPublish: boolean;
  canUnpublish: boolean;
  /** Restoration requires BOTH write and publish. */
  canRestore: boolean;
}

/**
 * Editor is read-only without `content.write`, and archived pages stay
 * read-only for everyone in this editor (CMS04-B). Server-derived only.
 */
export function isEditorReadOnly(
  capabilities: ContentCapabilities,
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED',
): boolean {
  return !capabilities.canWrite || status === 'ARCHIVED';
}

export function deriveContentCapabilities(
  grantedPermissions: readonly string[],
): ContentCapabilities {
  const canWrite = hasPermission(grantedPermissions, PERMISSIONS.content.write);
  const canPublish = hasPermission(grantedPermissions, PERMISSIONS.content.publish);
  return {
    canRead: hasPermission(grantedPermissions, PERMISSIONS.content.read),
    canWrite,
    canPublish,
    canUnpublish: canPublish,
    canRestore: hasAllPermissions(grantedPermissions, [
      PERMISSIONS.content.write,
      PERMISSIONS.content.publish,
    ]),
  };
}
