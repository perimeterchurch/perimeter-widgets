import type { CelebrationHonoree } from './use-submit-celebration-note';

/** What the visitor has typed so far for one person. */
export interface NoteDraft {
  message: string;
  anonymous: boolean;
}

export const EMPTY_DRAFT: NoteDraft = { message: '', anonymous: false };

/** The note in progress when the visitor left to sign in. */
export interface PendingNote {
  honoree: CelebrationHonoree;
  draft: NoteDraft;
}

/**
 * The note in progress is kept while the visitor leaves for MP's sign-in, so
 * the form reopens on their return with the person, the text and the
 * anonymous choice as they left them. sessionStorage: it lasts across MP's
 * redirect in this tab only, and is cleared as soon as it is read back.
 * Storage can throw (blocked or sandboxed); losing the note there only means
 * starting it again, so failures are ignored.
 */
const KEY = 'celebration-notes:pending-note';

export function rememberPendingNote(note: PendingNote): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(note));
  } catch {
    // Storage unavailable: the visitor starts the note again after signing in.
  }
}

/** The saved note, or null when there is none or it isn't one this widget wrote. */
export function readPendingNote(): { honoree: string; draft: NoteDraft } | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw === null ? null : parsePendingNote(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function clearPendingNote(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}

function parsePendingNote(value: unknown): { honoree: string; draft: NoteDraft } | null {
  if (typeof value !== 'object' || value === null) return null;
  const { honoree, draft } = value as { honoree?: unknown; draft?: unknown };
  if (typeof honoree !== 'string' || typeof draft !== 'object' || draft === null) return null;
  const { message, anonymous } = draft as { message?: unknown; anonymous?: unknown };
  if (typeof message !== 'string' || typeof anonymous !== 'boolean') return null;
  return { honoree, draft: { message, anonymous } };
}
