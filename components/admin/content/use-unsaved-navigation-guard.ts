/**
 * Unsaved-changes and pending-operation navigation guard (CMS04-C-R).
 *
 * Covers, without any Next.js router internals:
 * - same-tab Next `<Link>` clicks (sidebar, breadcrumbs): capture-phase
 *   click interception with confirm/cancel;
 * - browser back/forward: a single sentinel history entry `{ cmsEditorGuard: true }`
 *   reused across dirty/clean cycles without accumulating duplicate entries;
 * - refresh / tab close: `beforeunload`;
 * - sign-out form submission (marked `data-cms-sign-out` in the shell):
 *   a failed sign-out never leaves the guard permanently bypassed.
 *
 * Limitations (documented honestly): programmatic `router.push()` calls
 * issued by OTHER mounted code cannot be intercepted through public APIs —
 * this editor's own actions never navigate away while dirty (reloads use
 * explicit confirmation), and every link/form path above is guarded.
 * Clean, idle editors never prompt.
 */

'use client';

import { useEffect, useRef } from 'react';

export const UNSAVED_CONFIRM_MESSAGE =
  'You have unsaved changes that will be lost. Leave this page anyway?';

export const PENDING_OP_CONFIRM_MESSAGE =
  'A save or publication operation is still in progress. Leaving now may leave your editor out of sync. Leave this page anyway?';

/** Pure decision: block only when guarded (dirty or busy) and the user has not confirmed. */
export function shouldBlockNavigation(guarded: boolean, confirmed: boolean): boolean {
  return guarded && !confirmed;
}

/** Pure beforeunload handling for a minimal event shape (unit-testable). */
export function handleBeforeUnload(
  event: { preventDefault: () => void; returnValue: string },
  guarded: boolean,
): void {
  if (!guarded) return;
  event.preventDefault();
  event.returnValue = '';
}

function isGuardSentinelState(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { cmsEditorGuard?: unknown }).cmsEditorGuard === true
  );
}

export function useUnsavedNavigationGuard(dirty: boolean, busy = false): void {
  const allowPopOnceRef = useRef(false);
  const signOutPendingRef = useRef(false);
  const guarded = dirty || busy;

  useEffect(() => {
    if (!guarded) {
      signOutPendingRef.current = false;
      return;
    }

    const confirmLeave = () =>
      window.confirm(busy ? PENDING_OP_CONFIRM_MESSAGE : UNSAVED_CONFIRM_MESSAGE);

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      handleBeforeUnload(event, !signOutPendingRef.current);
    };

    const armSentinel = () => {
      if (isGuardSentinelState(window.history.state)) return;
      window.history.pushState({ cmsEditorGuard: true }, '', window.location.href);
    };
    armSentinel();

    const onPopState = () => {
      if (allowPopOnceRef.current) {
        allowPopOnceRef.current = false;
        return;
      }
      if (confirmLeave()) {
        allowPopOnceRef.current = true;
        window.history.back();
      } else {
        window.setTimeout(armSentinel, 0);
      }
    };

    const onClickCapture = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#')) return;
      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (confirmLeave()) {
        signOutPendingRef.current = true;
        window.location.assign(url.href);
      }
    };

    let signOutResetTimer: number | undefined;
    const onSubmitCapture = (event: SubmitEvent) => {
      const form = event.target as HTMLFormElement | null;
      if (!form?.dataset?.cmsSignOut) return;
      if (!confirmLeave()) {
        event.preventDefault();
        event.stopPropagation();
      } else {
        // Temporarily allow beforeunload for the sign-out navigation; reset if
        // sign-out fails and the editor stays mounted.
        signOutPendingRef.current = true;
        window.clearTimeout(signOutResetTimer);
        signOutResetTimer = window.setTimeout(() => {
          signOutPendingRef.current = false;
        }, 3000);
      }
    };

    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('popstate', onPopState);
    document.addEventListener('click', onClickCapture, true);
    document.addEventListener('submit', onSubmitCapture, true);
    return () => {
      window.clearTimeout(signOutResetTimer);
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('popstate', onPopState);
      document.removeEventListener('click', onClickCapture, true);
      document.removeEventListener('submit', onSubmitCapture, true);
    };
  }, [guarded, busy]);
}
