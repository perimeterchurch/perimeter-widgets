import type { CelebrationHonoree } from './use-submit-celebration-note';

/** What the visitor has typed so far for one person. */
export interface NoteDraft {
  message: string;
  anonymous: boolean;
}

export const EMPTY_DRAFT: NoteDraft = { message: '', anonymous: false };

/**
 * Who typed a draft, as a one-way tag of the runtime's `tokenSubject`. Never
 * the subject itself: for a token that isn't a JWT with a `sub`, the subject
 * is the raw bearer token, which must not be copied into storage.
 */
export type WriterTag = string & { readonly __brand: 'WriterTag' };

/**
 * The tag for a signed-in person. A 53-bit non-cryptographic hash: it only has
 * to tell two people on one page apart, and it reveals nothing usable about a
 * high-entropy token.
 */
export function writerTag(subject: string): WriterTag {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < subject.length; i++) {
    const ch = subject.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36) as WriterTag;
}

/**
 * The note the visitor is on: who it is to, what they have typed, and who typed
 * it. `writer` is null while the draft holds nothing anyone typed.
 */
export interface SavedNote {
  honoree: CelebrationHonoree;
  draft: NoteDraft;
  writer: WriterTag | null;
}

/** A saved note as read back, before its honoree is checked against the widget's own. */
export interface StoredNote {
  honoree: string;
  draft: NoteDraft;
  writer: WriterTag | null;
}

/**
 * The note in progress as `reader` may see it: someone other than its writer
 * gets the person it is to, but not another member's words.
 */
export function noteForReader<N extends { draft: NoteDraft; writer: WriterTag | null }>(
  note: N,
  reader: WriterTag | null,
): N {
  const writtenBySomeoneElse = note.writer !== null && reader !== null && reader !== note.writer;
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
  return { honoree, draft: { message, anonymous }, writer: writer as WriterTag | null };
}
