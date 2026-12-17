import * as React from 'react';
import type { AuthProvider } from '@perimeter/auth';
import { tokenSubject } from '@perimeter/widget-runtime';
import { HonoreePicker } from './components/HonoreePicker';
import { NoteForm } from './components/NoteForm';
import { SignInPrompt } from './components/SignInPrompt';
import { honoreesWithPhotos, type Honoree } from './honorees';
import { mpAppRootOnPage, startMPSignIn } from './mp-sign-in';
import {
  EMPTY_DRAFT,
  noteForReader,
  readSavedNote,
  saveNote,
  writerTag,
  type NoteDraft,
  type WriterTag,
} from './note-in-progress';

export interface AppProps {
  config: {
    bobCarterPhotoUrl?: string | undefined;
    randySchlichtingPhotoUrl?: string | undefined;
  };
  auth: AuthProvider;
}

/**
 * The note on screen: who it is to, the draft, who typed the draft, and whether
 * it has been sent (or is on its way), after which it is no longer saved.
 */
interface OpenNote {
  honoree: Honoree;
  draft: NoteDraft;
  writer: WriterTag | null;
  sent: boolean;
}

/**
 * Two screens: pick a person, then write to them. Choosing a card swaps the
 * picker for that person's form; "Back" and "Send another note" swap it back.
 * There is no heading: the host page introduces the widget above it.
 *
 * Anyone sees the cards; sign-in is asked for only once a person is chosen.
 * The note on screen is saved to sessionStorage on every change and read back
 * on mount, because this widget does not stay mounted: the runtime remounts it
 * when the signed-in person goes away (expiry, sign-out), and the Sign in
 * button leaves the page for MP. The draft comes back for the person who typed
 * it, or while signed out; someone else signing in gets the same person to
 * write to but an empty note. Once sent, the saved copy is gone, so a reload
 * or remount starts on the cards.
 */
export function App({ config, auth }: AppProps): React.JSX.Element {
  const honorees = honoreesWithPhotos({
    bobCarterPhotoUrl: config.bobCarterPhotoUrl,
    randySchlichtingPhotoUrl: config.randySchlichtingPhotoUrl,
  });
  const [subject, setSubject] = React.useState(() => tokenSubject(auth.getToken()));
  React.useEffect(() => {
    setSubject(tokenSubject(auth.getToken()));
    return auth.onChange((token) => setSubject(tokenSubject(token)));
  }, [auth]);
  const reader = subject === null ? null : writerTag(subject);
  const [savedNote, setNote] = React.useState(() => openSavedNote(honorees));
  const note = savedNote === null ? null : noteForReader(savedNote, reader);
  useSaveNote(note);
  const returnsFromCache = useReturnsFromBackForwardCache();

  // MP's script is a plain tag in the page's HTML, so it is there (or not) by mount.
  const [mpAppRoot] = React.useState(mpAppRootOnPage);
  const signIn =
    note !== null && mpAppRoot !== null ? (): Promise<boolean> => startMPSignIn(mpAppRoot) : null;

  const choose = (honoree: Honoree): void =>
    setNote({ honoree, draft: EMPTY_DRAFT, writer: null, sent: false });
  const backToCards = (): void => setNote(null);
  const updateDraft = (draft: NoteDraft): void =>
    setNote(note === null ? null : { ...note, draft, writer: reader, sent: false });
  // Marked sent as the request leaves, not when it answers: if the form is gone
  // by then (the session ended mid-send), nothing would clear the saved copy,
  // and the member would get back a note they had already sent.
  const markSent = (sent: boolean): void => setNote(note === null ? null : { ...note, sent });

  return (
    <div className="@container mx-auto grid max-w-3xl gap-6 p-4 text-left">
      {note === null ? (
        <HonoreePicker honorees={honorees} onChoose={choose} />
      ) : subject !== null ? (
        <NoteForm
          honoree={note.honoree}
          draft={note.draft}
          onDraftChange={updateDraft}
          onSending={() => markSent(true)}
          onSendFailed={() => markSent(false)}
          onDone={backToCards}
        />
      ) : (
        // A fresh prompt each time the page comes back from the browser's
        // back/forward cache, so "Signing in…" never outlives the trip to MP.
        <SignInPrompt
          key={returnsFromCache}
          honoree={note.honoree}
          onSignIn={signIn}
          onBack={backToCards}
        />
      )}
    </div>
  );
}

function openSavedNote(honorees: Honoree[]): OpenNote | null {
  const saved = readSavedNote();
  const honoree = honorees.find((h) => h.id === saved?.honoree);
  return saved !== null && honoree !== undefined
    ? { honoree, draft: saved.draft, writer: saved.writer, sent: false }
    : null;
}

/** Keeps the saved copy in step with the note on screen; a sent note has none. */
function useSaveNote(note: OpenNote | null): void {
  const kept = note !== null && !note.sent ? note : null;
  const honoree = kept?.honoree.id ?? null;
  const message = kept?.draft.message ?? '';
  const anonymous = kept?.draft.anonymous ?? false;
  const writer = kept?.writer ?? null;
  React.useEffect(() => {
    saveNote(honoree === null ? null : { honoree, draft: { message, anonymous }, writer });
  }, [honoree, message, anonymous, writer]);
}

/**
 * Counts the times the browser restored this page from its back/forward cache,
 * as it can when the visitor presses Back on MP's sign-in page. A restored page
 * keeps its state, "Signing in…" included, so the prompt is remounted.
 */
function useReturnsFromBackForwardCache(): number {
  const [returns, setReturns] = React.useState(0);
  React.useEffect(() => {
    function onPageShow(event: PageTransitionEvent): void {
      if (event.persisted) setReturns((n) => n + 1);
    }
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);
  return returns;
}
