import * as React from 'react';
import type { AuthProvider } from '@perimeter/auth';
import { HonoreePicker } from './components/HonoreePicker';
import { NoteForm } from './components/NoteForm';
import { SignInPrompt } from './components/SignInPrompt';
import { honoreesWithPhotos, type Honoree } from './honorees';
import { mpAppRootOnPage, startMPSignIn } from './mp-sign-in';
import { clearPendingHonoree, readPendingHonoree, rememberPendingHonoree } from './pending-honoree';

export interface AppProps {
  config: {
    bobCarterPhotoUrl?: string | undefined;
    randySchlichtingPhotoUrl?: string | undefined;
  };
  auth: AuthProvider;
}

/**
 * Two screens: pick a person, then write to them. Choosing a card swaps the
 * picker for that person's form; "Back" and "Send another note" swap it back.
 * There is no heading: the host page introduces the widget above it.
 *
 * Anyone sees the cards; sign-in is asked for only once a person is chosen.
 * The Sign in button leaves the page for MP, so the choice is saved first and
 * picked up again on the way back. The session is watched, not read once —
 * MP's script writes the token after this widget mounts.
 */
export function App({ config, auth }: AppProps): React.JSX.Element {
  const honorees = honoreesWithPhotos({
    bobCarterPhotoUrl: config.bobCarterPhotoUrl,
    randySchlichtingPhotoUrl: config.randySchlichtingPhotoUrl,
  });
  const [selected, setSelected] = React.useState<Honoree | null>(() => {
    const pendingId = readPendingHonoree();
    return honorees.find((honoree) => honoree.id === pendingId) ?? null;
  });
  // Resume the saved choice once: clear it so a later visit starts on the cards.
  React.useEffect(clearPendingHonoree, []);
  const [signedIn, setSignedIn] = React.useState(() => auth.isAuthenticated());
  React.useEffect(() => auth.onChange(() => setSignedIn(auth.isAuthenticated())), [auth]);

  // MP's script is a plain tag in the page's HTML, so it is there (or not) by mount.
  const [mpAppRoot] = React.useState(mpAppRootOnPage);
  const signIn =
    selected !== null && mpAppRoot !== null
      ? (): Promise<boolean> => {
          rememberPendingHonoree(selected.id);
          return startMPSignIn(mpAppRoot);
        }
      : null;

  const backToCards = (): void => setSelected(null);

  return (
    <div className="@container mx-auto grid max-w-3xl gap-6 p-4 text-left">
      {selected === null ? (
        <HonoreePicker honorees={honorees} onChoose={setSelected} />
      ) : signedIn ? (
        <NoteForm honoree={selected} onDone={backToCards} />
      ) : (
        <SignInPrompt honoree={selected} onSignIn={signIn} onBack={backToCards} />
      )}
    </div>
  );
}
