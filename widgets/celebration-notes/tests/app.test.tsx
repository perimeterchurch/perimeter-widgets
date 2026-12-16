/// <reference types="@testing-library/jest-dom/vitest" />
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import type { AuthProvider } from '@perimeter/auth';
import { App } from '../src/app';
import { initialsOf } from '../src/honorees';

// The form submits through a React Query mutation, which needs an ApiClient +
// QueryClient context the test doesn't provide. Mock the hook so each test can
// drive a specific mutation state and see what was sent.
const mutate = vi.fn();
const reset = vi.fn();
let mutationState = { isPending: false, isSuccess: false, isError: false };
vi.mock('../src/use-submit-celebration-note', () => ({
  useSubmitCelebrationNote: () => ({ ...mutationState, mutate, reset }),
}));

// Whether the page loads MP's script, and what starting sign-in does.
const MP_ROOT = 'https://mp.example.org/widgets';
const mpSignIn = vi.hoisted(() => ({
  root: null as string | null,
  start: vi.fn<(root: string) => Promise<boolean>>(),
}));
vi.mock('../src/mp-sign-in', () => ({
  mpAppRootOnPage: () => mpSignIn.root,
  startMPSignIn: (root: string) => mpSignIn.start(root),
}));

/** A page that loads MP's script; starting sign-in leaves the page, or fails. */
function onPageWithMPScript(leaves = true): void {
  mpSignIn.root = MP_ROOT;
  mpSignIn.start.mockResolvedValue(leaves);
}

const config = {};

/**
 * A stand-in for the MP session: starts signed in or out; `completeSignIn`
 * plays MP's sign-in finishing and the token appearing; `expire` plays the
 * token running out with no silent refresh.
 */
function fakeAuth(
  signedIn: boolean,
): AuthProvider & { completeSignIn: () => void; expire: () => void } {
  let token: string | null = signedIn ? 'token' : null;
  const listeners = new Set<(token: string | null) => void>();
  return {
    getToken: () => token,
    isAuthenticated: () => token !== null,
    onChange: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    completeSignIn: () => {
      token = 'token';
      listeners.forEach((cb) => cb(token));
    },
    expire: () => {
      token = null;
      listeners.forEach((cb) => cb(token));
    },
  };
}

const PENDING_KEY = 'celebration-notes:pending-note';

function typeNote(text: string): void {
  fireEvent.change(screen.getByLabelText('Your note'), { target: { value: text } });
}

/** The browser restoring the page from its back/forward cache. */
function returnFromBackForwardCache(): void {
  const event = new Event('pageshow') as PageTransitionEvent;
  Object.defineProperty(event, 'persisted', { value: true });
  act(() => {
    window.dispatchEvent(event);
  });
}

const signedIn = fakeAuth(true);

function chooseRandy(): void {
  fireEvent.click(screen.getByRole('button', { name: /write a note to randy schlichting/i }));
}

beforeEach(() => {
  mutate.mockReset();
  reset.mockReset();
  mutationState = { isPending: false, isSuccess: false, isError: false };
  mpSignIn.root = null;
  mpSignIn.start.mockReset();
  sessionStorage.clear();
});

describe('celebration-notes widget App', () => {
  it('opens on a card for each person, with no heading of its own', () => {
    render(<App config={config} auth={signedIn} />);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.getByRole('button', { name: /write a note to bob carter/i })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /write a note to randy schlichting/i }),
    ).toBeInTheDocument();
  });

  it('shows initials when no photo is configured, and the photo when one is', () => {
    const { container } = render(
      <App
        config={{ ...config, bobCarterPhotoUrl: 'https://example.com/bob.jpg' }}
        auth={signedIn}
      />,
    );
    expect(container.querySelector('img[src="https://example.com/bob.jpg"]')).not.toBeNull();
    expect(screen.getByText('RS')).toBeInTheDocument();
  });

  it("opens the chosen person's form and goes back to the cards", () => {
    render(<App config={config} auth={signedIn} />);
    chooseRandy();
    expect(screen.getByText('To Randy Schlichting')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('button', { name: /write a note to bob carter/i })).toBeInTheDocument();
  });

  it('sends the honoree, the trimmed message and the anonymous flag', () => {
    render(<App config={config} auth={signedIn} />);
    chooseRandy();
    fireEvent.change(screen.getByLabelText('Your note'), {
      target: { value: '  Thank you for everything!  ' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: /send anonymously/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Send note' }));
    expect(mutate).toHaveBeenCalledWith({
      honoree: 'randy-schlichting',
      message: 'Thank you for everything!',
      anonymous: true,
    });
  });

  it('keeps Send disabled until something is written', () => {
    render(<App config={config} auth={signedIn} />);
    chooseRandy();
    expect(screen.getByRole('button', { name: 'Send note' })).toBeDisabled();
  });

  it('thanks the sender once the note is sent', () => {
    mutationState = { isPending: false, isSuccess: true, isError: false };
    render(<App config={config} auth={signedIn} />);
    chooseRandy();
    expect(screen.getByText(/your note to randy schlichting has been sent/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Send another note' }));
    expect(screen.getByRole('button', { name: /write a note to bob carter/i })).toBeInTheDocument();
  });

  it('shows an error when sending fails', () => {
    mutationState = { isPending: false, isSuccess: false, isError: true };
    render(<App config={config} auth={signedIn} />);
    chooseRandy();
    expect(screen.getByRole('alert')).toHaveTextContent(/something went wrong/i);
  });

  it('shows the cards when signed out, and asks for sign-in once a person is chosen', () => {
    render(<App config={config} auth={fakeAuth(false)} />);
    expect(screen.getByRole('button', { name: /write a note to bob carter/i })).toBeInTheDocument();
    chooseRandy();
    expect(screen.getByText(/please sign in to send a note/i)).toBeInTheDocument();
    expect(screen.queryByLabelText('Your note')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('button', { name: /write a note to bob carter/i })).toBeInTheDocument();
  });

  it("leaves out the Sign in button when the page can't start sign-in", () => {
    render(<App config={config} auth={fakeAuth(false)} />);
    chooseRandy();
    expect(screen.getByText('Please sign in to send a note.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
  });

  it('opens the form as soon as the visitor signs in', () => {
    const auth = fakeAuth(false);
    render(<App config={config} auth={auth} />);
    chooseRandy();
    act(() => auth.completeSignIn());
    expect(screen.getByLabelText('Your note')).toBeInTheDocument();
    expect(screen.getByText('To Randy Schlichting')).toBeInTheDocument();
  });

  it('offers a Sign in button that remembers the chosen person before leaving', async () => {
    onPageWithMPScript();
    render(<App config={config} auth={fakeAuth(false)} />);
    chooseRandy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    // Let the sign-in promise settle.
    await act(() => Promise.resolve());
    expect(mpSignIn.start).toHaveBeenCalledWith(MP_ROOT);
    expect(JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null')).toEqual({
      honoree: 'randy-schlichting',
      draft: { message: '', anonymous: false },
    });
    expect(screen.getByRole('button', { name: /signing in/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Back' })).toBeEnabled();
  });

  it('keeps the note being written when the session expires, and gives it back on sign-in', () => {
    const auth = fakeAuth(true);
    render(<App config={config} auth={auth} />);
    chooseRandy();
    typeNote('Thank you for everything!');
    fireEvent.click(screen.getByRole('checkbox', { name: /send anonymously/i }));
    act(() => auth.expire());
    expect(screen.getByText('Please sign in to send a note.')).toBeInTheDocument();
    act(() => auth.completeSignIn());
    expect(screen.getByLabelText('Your note')).toHaveValue('Thank you for everything!');
    expect(screen.getByRole('checkbox', { name: /send anonymously/i })).toBeChecked();
  });

  it('saves the note being written before leaving for sign-in', async () => {
    onPageWithMPScript();
    const auth = fakeAuth(true);
    render(<App config={config} auth={auth} />);
    chooseRandy();
    typeNote('Thank you for everything!');
    act(() => auth.expire());
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await act(() => Promise.resolve());
    expect(JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null')).toEqual({
      honoree: 'randy-schlichting',
      draft: { message: 'Thank you for everything!', anonymous: false },
    });
  });

  it("starts a new person's note empty", () => {
    render(<App config={config} auth={signedIn} />);
    chooseRandy();
    typeNote('For Randy');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(screen.getByRole('button', { name: /write a note to bob carter/i }));
    expect(screen.getByLabelText('Your note')).toHaveValue('');
  });

  it('resets Sign in when the browser brings the page back from MP', async () => {
    onPageWithMPScript();
    render(<App config={config} auth={fakeAuth(false)} />);
    chooseRandy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await act(() => Promise.resolve());
    expect(screen.getByRole('button', { name: /signing in/i })).toBeDisabled();
    returnFromBackForwardCache();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
    expect(screen.getByText('To Randy Schlichting')).toBeInTheDocument();
    expect(sessionStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it("drops the Sign in button when sign-in can't start", async () => {
    onPageWithMPScript(false);
    render(<App config={config} auth={fakeAuth(false)} />);
    chooseRandy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    // Let the sign-in promise settle.
    await act(() => Promise.resolve());
    expect(screen.getByText('Please sign in to send a note.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
  });

  it('reopens the note on returning from sign-in, once', () => {
    sessionStorage.setItem(
      PENDING_KEY,
      JSON.stringify({
        honoree: 'randy-schlichting',
        draft: { message: 'Thank you for everything!', anonymous: true },
      }),
    );
    const { unmount } = render(<App config={config} auth={signedIn} />);
    expect(screen.getByText('To Randy Schlichting')).toBeInTheDocument();
    expect(screen.getByLabelText('Your note')).toHaveValue('Thank you for everything!');
    expect(screen.getByRole('checkbox', { name: /send anonymously/i })).toBeChecked();
    expect(sessionStorage.getItem(PENDING_KEY)).toBeNull();
    unmount();
    render(<App config={config} auth={signedIn} />);
    expect(screen.getByRole('button', { name: /write a note to bob carter/i })).toBeInTheDocument();
  });

  it("ignores a saved note it can't read", () => {
    sessionStorage.setItem(PENDING_KEY, '{"honoree":"randy-schlichting"}');
    render(<App config={config} auth={signedIn} />);
    expect(screen.getByRole('button', { name: /write a note to bob carter/i })).toBeInTheDocument();
  });
});

describe('initialsOf', () => {
  it('takes the first letter of each name', () => {
    expect(initialsOf('Bob Carter')).toBe('BC');
    expect(initialsOf('Randy  Schlichting')).toBe('RS');
  });
});
