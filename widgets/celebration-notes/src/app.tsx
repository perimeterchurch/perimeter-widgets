import * as React from 'react';
import type { AuthProvider } from '@perimeter/auth';
import { HonoreePicker } from './components/HonoreePicker';
import { NoteForm } from './components/NoteForm';
import { SignInPrompt } from './components/SignInPrompt';
import { honoreesWithPhotos, type Honoree } from './honorees';
import { mpAppRootOnPage, startMPSignIn } from './mp-sign-in';
import {
  EMPTY_DRAFT,
  clearPendingNote,
  readPendingNote,
  rememberPendingNote,
  type NoteDraft,
} from './pending-note';

export interface AppProps {
  config: {
    bobCarterPhotoUrl?: string | undefined;
    randySchlichtingPhotoUrl?: string | undefined;
  };
  auth: AuthProvider;
}

interface NoteInProgress {
  honoree: Honoree;
  draft: NoteDraft;
}

/**
 * Two screens: pick a person, then write to them. Choosing a card swaps the
 * picker for that person's form; "Back" and "Send another note" swap it back.
 * There is no heading: the host page introduces the widget above it.
 *
 * Anyone sees the cards; sign-in is asked for only once a person is chosen.
 * The session is watched, not read once — MP's script writes the token after
 * this widget mounts, and it can also expire mid-note. The draft lives here,
 * not in the form, so a session that drops while the visitor types doesn't
 * take their text with it; the Sign in button saves it before leaving for MP,
 * and it is picked up again on the way back.
 */
export function App({ config, auth }: AppProps): React.JSX.Element {
  const honorees = honoreesWithPhotos({
    bobCarterPhotoUrl: config.bobCarterPhotoUrl,
    randySchlichtingPhotoUrl: config.randySchlichtingPhotoUrl,
  });
  const [note, setNote] = React.useState<NoteInProgress | null>(() =>
    noteResumedFromSignIn(honorees),
  );
  // Resume the saved note once: clear it so a later visit starts on the cards.
  React.useEffect(clearPendingNote, []);
  const [signedIn, setSignedIn] = React.useState(() => auth.isAuthenticated());
  React.useEffect(() => auth.onChange(() => setSignedIn(auth.isAuthenticated())), [auth]);
  const returnsFromCache = useReturnsFromBackForwardCache();

  // MP's script is a plain tag in the page's HTML, so it is there (or not) by mount.
  const [mpAppRoot] = React.useState(mpAppRootOnPage);
  const signIn =
    note !== null && mpAppRoot !== null
      ? (): Promise<boolean> => {
          rememberPendingNote({ honoree: note.honoree.id, draft: note.draft });
          return startMPSignIn(mpAppRoot);
        }
      : null;

  const choose = (honoree: Honoree): void => setNote({ honoree, draft: EMPTY_DRAFT });
  const backToCards = (): void => setNote(null);
  const updateDraft = (draft: NoteDraft): void =>
    setNote((current) => (current === null ? null : { ...current, draft }));

  return (
    <div className="@container mx-auto grid max-w-3xl gap-6 p-4 text-left">
      {note === null ? (
        <HonoreePicker honorees={honorees} onChoose={choose} />
      ) : signedIn ? (
        <NoteForm
          honoree={note.honoree}
          draft={note.draft}
          onDraftChange={updateDraft}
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

function noteResumedFromSignIn(honorees: Honoree[]): NoteInProgress | null {
  const pending = readPendingNote();
  const honoree = honorees.find((h) => h.id === pending?.honoree);
  return pending !== null && honoree !== undefined ? { honoree, draft: pending.draft } : null;
}

/**
 * Counts the times the browser restored this page from its back/forward cache,
 * as it can when the visitor presses Back on MP's sign-in page. A restored page
 * keeps its state, so the saved note is dropped too: it was for a sign-in that
 * didn't happen, and would otherwise reopen on the next visit.
 */
function useReturnsFromBackForwardCache(): number {
  const [returns, setReturns] = React.useState(0);
  React.useEffect(() => {
    function onPageShow(event: PageTransitionEvent): void {
      if (!event.persisted) return;
      clearPendingNote();
      setReturns((n) => n + 1);
    }
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);
  return returns;
}
