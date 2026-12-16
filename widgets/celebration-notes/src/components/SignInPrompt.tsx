import * as React from 'react';
import { Button } from '@perimeter/ui/button';
import { Spinner } from '@perimeter/ui/spinner';
import type { Honoree } from '../honorees';
import { HonoreePhoto } from './HonoreePhoto';

export interface SignInPromptProps {
  honoree: Honoree;
  /**
   * Leaves for MP's sign-in, resolving false if it couldn't. Null when this
   * page can't start MP's sign-in (no MP widgets script on it).
   */
  onSignIn: (() => Promise<boolean>) | null;
  onBack: () => void;
}

/**
 * Shown in place of the note form to a signed-out visitor: one line and a
 * Sign in button. The button is left out where the page can't start MP's
 * sign-in, or once starting it fails; the visitor can still sign in with the
 * page's own login link, and the App swaps in the form once the session appears.
 * "Signing in…" stays until the page is gone; the App remounts this prompt if
 * the browser brings the page back from its back/forward cache.
 */
export function SignInPrompt({ honoree, onSignIn, onBack }: SignInPromptProps): React.JSX.Element {
  const [leaving, setLeaving] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const canSignIn = onSignIn !== null && !failed;

  function handleSignIn(): void {
    if (onSignIn === null) return;
    setLeaving(true);
    void onSignIn().then((left) => {
      if (left) return;
      setLeaving(false);
      setFailed(true);
    });
  }

  return (
    <div className="grid gap-5" role="status">
      <div className="flex items-center gap-4">
        <HonoreePhoto honoree={honoree} className="size-16 shrink-0 text-xl" />
        <p className="font-sans text-xl font-bold text-fg">To {honoree.name}</p>
      </div>
      <div className="grid gap-2 border border-secondary bg-bg p-4 @md:p-6">
        <p className="font-sans text-base font-bold text-fg">Please sign in to send a note.</p>
      </div>
      <div className="flex flex-wrap gap-3">
        {canSignIn && (
          <Button type="button" size="lg" onClick={handleSignIn} disabled={leaving}>
            {leaving ? (
              <>
                <Spinner className="mr-2" />
                Signing in…
              </>
            ) : (
              'Sign in'
            )}
          </Button>
        )}
        {/* Never disabled: it is the way out if the trip to MP doesn't happen. */}
        <Button type="button" variant="secondary" size="lg" onClick={onBack}>
          Back
        </Button>
      </div>
    </div>
  );
}
