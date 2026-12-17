import type { CelebrationHonoree } from './use-submit-celebration-note';

/** What the visitor has typed so far for one person. */
export interface NoteDraft {
  message: string;
  anonymous: boolean;
}

export const EMPTY_DRAFT: NoteDraft = { message: '', anonymous: false };

/**
 * The note the visitor is on: who it is to, what they have typed, and who typed
 * it. `writer` is the signed-in person's subject (the runtime's
 * `tokenSubject`), or null while the draft holds nothing anyone typed.
 */
export interface SavedNote {
  honoree: CelebrationHonoree;
  draft: NoteDraft;
  writer: string | null;
}

/** A saved note as read back, before its honoree is checked against the widget's own. */
export interface StoredNote {
  honoree: string;
  draft: NoteDraft;
  writer: string | null;
}

/**
 * The note in progress for someone else who signs in on the same page: the
 * person it is to, but not another member's words.
 */
export function noteForSubject<N extends { draft: NoteDraft; writer: string | null }>(
  note: N,
  subject: string | null,
): N {
  const writtenBySomeoneElse = note.writer !== null && subject !== null && subject !== note.writer;
  return writtenBySomeoneElse ? { ...note, draft: EMPTY_DRAFT, writer: null } : note;
}

/**
 * The note in progress is kept in sessionStorage on every change, not just in
 * React state. The widget runtime remounts an `auth: 'optional'` widget when
 * its signed-in person goes away (expiry, sign-out), and MP's sign-in leaves
 * the page altogether; either way the visitor comes back to the note as they
 * left it. sessionStorage is this tab only. Storage can throw (blocked or
 * sandboxed); losing the note there only means starting it again, so failures
 * are ignored.
 */
const KEY = 'celebration-notes:note-in-progress';

export function saveNote(note: SavedNote | null): void {
  try {
    if (note === null) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, JSON.stringify(note));
  } catch {
    // Storage unavailable: the note lasts only while the widget stays mounted.
  }
}

/** The saved note, or null when there is none or it isn't one this widget wrote. */
export function readSavedNote(): StoredNote | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw === null ? null : parseStoredNote(JSON.parse(raw));
  } catch {
    return null;
  }
}

function parseStoredNote(value: unknown): StoredNote | null {
  if (typeof value !== 'object' || value === null) return null;
  const { honoree, draft, writer } = value as {
    honoree?: unknown;
    draft?: unknown;
    writer?: unknown;
  };
  if (typeof honoree !== 'string' || typeof draft !== 'object' || draft === null) return null;
  if (writer !== null && typeof writer !== 'string') return null;
  const { message, anonymous } = draft as { message?: unknown; anonymous?: unknown };
  if (typeof message !== 'string' || typeof anonymous !== 'boolean') return null;
  return { honoree, draft: { message, anonymous }, writer };
}
