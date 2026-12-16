import type { CelebrationHonoree } from './use-submit-celebration-note';

/**
 * Who the visitor chose before leaving to sign in, so the form for that person
 * reopens on their return. sessionStorage: it lasts across MP's redirect in
 * this tab only. Storage can throw (blocked or sandboxed), and losing the
 * choice only means picking the person again, so failures are ignored.
 */
const KEY = 'celebration-notes:pending-honoree';

export function rememberPendingHonoree(id: CelebrationHonoree): void {
  try {
    sessionStorage.setItem(KEY, id);
  } catch {
    // Storage unavailable: the visitor picks the person again after signing in.
  }
}

export function readPendingHonoree(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function clearPendingHonoree(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}
