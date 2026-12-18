/// <reference types="@testing-library/jest-dom/vitest" />
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import type { AuthProvider } from '@perimeter/auth';
import { App } from '../src/app';
import { initialsOf } from '../src/honorees';
import { writerTag } from '../src/note-in-progress';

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
 * A stand-in for the MP session, holding one person's token or none.
 * `signIn(token)` plays MP's sign-in finishing; `expire` plays the token
 * running out with no silent refresh.
 */
function fakeAuth(
  initial: string | null,
): AuthProvider & { signIn: (token?: string) => void; expire: () => void } {
  let token = initial;
  const listeners = new Set<(token: string | null) => void>();
  const emit = (next: string | null): void => {
    token = next;
    listeners.forEach((cb) => cb(token));
  };
  return {
    getToken: () => token,
    isAuthenticated: () => token !== null,
    onChange: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    signIn: (next = 'alice') => emit(next),
    expire: () => emit(null),
  };
}

const NOTE_KEY = 'celebration-notes:note-in-progress';

function savedNote(): unknown {
  return JSON.parse(sessionStorage.getItem(NOTE_KEY) ?? 'null');
}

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

function chooseRandy(): void {
  fireEvent.click(screen.getByRole('button', { name: /write a note to randy schlichting/i }));
}

function expectCards(): void {
  expect(screen.getByRole('button', { name: /write a note to bob carter/i })).toBeInTheDocument();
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
    render(<App config={config} auth={fakeAuth('alice')} />);
    expect(screen.queryByRole('heading')).toBeNull();
    expectCards();
    expect(
      screen.getByRole('button', { name: /write a note to randy schlichting/i }),
    ).toBeInTheDocument();
  });

  it('shows initials when no photo is configured, and the photo when one is', () => {
    const { container } = render(
      <App
        config={{ ...config, bobCarterPhotoUrl: 'https://example.com/bob.jpg' }}
        auth={fakeAuth('alice')}
      />,
    );
    expect(container.querySelector('img[src="https://example.com/bob.jpg"]')).not.toBeNull();
    expect(screen.getByText('RS')).toBeInTheDocument();
  });

  it("opens the chosen person's form and goes back to the cards", () => {
    render(<App config={config} auth={fakeAuth('alice')} />);
    chooseRandy();
    expect(screen.getByText('To Randy Schlichting')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expectCards();
    expect(savedNote()).toBeNull();
  });

  it('sends the honoree, the trimmed message and the anonymous flag', () => {
    render(<App config={config} auth={fakeAuth('alice')} />);
    chooseRandy();
    typeNote('  Thank you for everything!  ');
    fireEvent.click(screen.getByRole('checkbox', { name: /send anonymously/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Send note' }));
    const [sent] = mutate.mock.calls[0] as [unknown];
    expect(sent).toEqual({
      honoree: 'randy-schlichting',
      message: 'Thank you for everything!',
      anonymous: true,
    });
  });

  it('forgets the saved note as soon as it is sent, before any answer', () => {
    render(<App config={config} auth={fakeAuth('alice')} />);
    chooseRandy();
    typeNote('Thank you for everything!');
    fireEvent.click(screen.getByRole('button', { name: 'Send note' }));
    expect(savedNote()).toBeNull();
  });

  it('keeps the saved note again if sending fails', () => {
    mutate.mockImplementation((_note: unknown, options: { onError: () => void }) =>
      options.onError(),
    );
    render(<App config={config} auth={fakeAuth('alice')} />);
    chooseRandy();
    typeNote('Thank you for everything!');
    fireEvent.click(screen.getByRole('button', { name: 'Send note' }));
    expect(savedNote()).toMatchObject({ draft: { message: 'Thank you for everything!' } });
  });

  it('starts on the cards after a reload once the note is sent', () => {
    const { unmount } = render(<App config={config} auth={fakeAuth('alice')} />);
    chooseRandy();
    typeNote('Thank you for everything!');
    fireEvent.click(screen.getByRole('button', { name: 'Send note' }));
    unmount();
    render(<App config={config} auth={fakeAuth('alice')} />);
    expectCards();
  });

  it('keeps Send disabled until something is written', () => {
    render(<App config={config} auth={fakeAuth('alice')} />);
    chooseRandy();
    expect(screen.getByRole('button', { name: 'Send note' })).toBeDisabled();
  });

  it('thanks the sender once the note is sent', () => {
    mutationState = { isPending: false, isSuccess: true, isError: false };
    render(<App config={config} auth={fakeAuth('alice')} />);
    chooseRandy();
    expect(screen.getByText(/your note to randy schlichting has been sent/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Send another note' }));
    expectCards();
  });

  it('shows an error when sending fails', () => {
    mutationState = { isPending: false, isSuccess: false, isError: true };
    render(<App config={config} auth={fakeAuth('alice')} />);
    chooseRandy();
    expect(screen.getByRole('alert')).toHaveTextContent(/something went wrong/i);
  });

  it('shows the cards when signed out, and asks for sign-in once a person is chosen', () => {
    render(<App config={config} auth={fakeAuth(null)} />);
    expectCards();
    chooseRandy();
    expect(screen.getByText(/please sign in to send a note/i)).toBeInTheDocument();
    expect(screen.queryByLabelText('Your note')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expectCards();
  });

  it("leaves out the Sign in button when the page can't start sign-in", () => {
    render(<App config={config} auth={fakeAuth(null)} />);
    chooseRandy();
    expect(screen.getByText('Please sign in to send a note.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
  });

  it('opens the form as soon as the visitor signs in', () => {
    const auth = fakeAuth(null);
    render(<App config={config} auth={auth} />);
    chooseRandy();
    act(() => auth.signIn());
    expect(screen.getByLabelText('Your note')).toBeInTheDocument();
    expect(screen.getByText('To Randy Schlichting')).toBeInTheDocument();
  });

  it('has the chosen person saved before Sign in leaves the page', async () => {
    onPageWithMPScript();
    render(<App config={config} auth={fakeAuth(null)} />);
    chooseRandy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    // Let the sign-in promise settle.
    await act(() => Promise.resolve());
    expect(mpSignIn.start).toHaveBeenCalledWith(MP_ROOT);
    expect(savedNote()).toEqual({
      honoree: 'randy-schlichting',
      draft: { message: '', anonymous: false },
      writer: null,
    });
    expect(screen.getByRole('button', { name: /signing in/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Back' })).toBeEnabled();
  });

  it('saves the note on every change, with who wrote it', () => {
    render(<App config={config} auth={fakeAuth('alice')} />);
    chooseRandy();
    typeNote('Thank you for everything!');
    fireEvent.click(screen.getByRole('checkbox', { name: /send anonymously/i }));
    expect(savedNote()).toEqual({
      honoree: 'randy-schlichting',
      draft: { message: 'Thank you for everything!', anonymous: true },
      writer: writerTag('token:alice'),
    });
  });

  it('never copies the sign-in token into storage', () => {
    // A token that isn't a JWT with a `sub` is its own subject at the runtime.
    render(<App config={config} auth={fakeAuth('opaque-bearer-token-123')} />);
    chooseRandy();
    typeNote('Thank you for everything!');
    expect(sessionStorage.getItem(NOTE_KEY)).not.toContain('opaque-bearer-token-123');
  });

  it('gives the note back when the same person signs in again', () => {
    const auth = fakeAuth('alice');
    render(<App config={config} auth={auth} />);
    chooseRandy();
    typeNote('Thank you for everything!');
    act(() => auth.expire());
    expect(screen.getByText('Please sign in to send a note.')).toBeInTheDocument();
    act(() => auth.signIn('alice'));
    expect(screen.getByLabelText('Your note')).toHaveValue('Thank you for everything!');
  });

  it("doesn't give one person's note to someone else who signs in", () => {
    const auth = fakeAuth('alice');
    render(<App config={config} auth={auth} />);
    chooseRandy();
    typeNote("Alice's words");
    act(() => auth.expire());
    act(() => auth.signIn('bob'));
    expect(screen.getByText('To Randy Schlichting')).toBeInTheDocument();
    expect(screen.getByLabelText('Your note')).toHaveValue('');
    expect(sessionStorage.getItem(NOTE_KEY)).not.toContain("Alice's words");
  });

  it("starts a new person's note empty", () => {
    render(<App config={config} auth={fakeAuth('alice')} />);
    chooseRandy();
    typeNote('For Randy');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(screen.getByRole('button', { name: /write a note to bob carter/i }));
    expect(screen.getByLabelText('Your note')).toHaveValue('');
  });

  it('resets Sign in when the browser brings the page back from MP', async () => {
    onPageWithMPScript();
    render(<App config={config} auth={fakeAuth(null)} />);
    chooseRandy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await act(() => Promise.resolve());
    expect(screen.getByRole('button', { name: /signing in/i })).toBeDisabled();
    returnFromBackForwardCache();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
    expect(screen.getByText('To Randy Schlichting')).toBeInTheDocument();
  });

  it("drops the Sign in button when sign-in can't start", async () => {
    onPageWithMPScript(false);
    render(<App config={config} auth={fakeAuth(null)} />);
    chooseRandy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    // Let the sign-in promise settle.
    await act(() => Promise.resolve());
    expect(screen.getByText('Please sign in to send a note.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
  });

  it('reopens the saved note for the person who wrote it', () => {
    sessionStorage.setItem(
      NOTE_KEY,
      JSON.stringify({
        honoree: 'randy-schlichting',
        draft: { message: 'Thank you for everything!', anonymous: true },
        writer: writerTag('token:alice'),
      }),
    );
    render(<App config={config} auth={fakeAuth('alice')} />);
    expect(screen.getByText('To Randy Schlichting')).toBeInTheDocument();
    expect(screen.getByLabelText('Your note')).toHaveValue('Thank you for everything!');
    expect(screen.getByRole('checkbox', { name: /send anonymously/i })).toBeChecked();
  });

  it("ignores a saved note it can't read", () => {
    sessionStorage.setItem(NOTE_KEY, '{"honoree":"randy-schlichting"}');
    render(<App config={config} auth={fakeAuth('alice')} />);
    expectCards();
  });
});

describe('initialsOf', () => {
  it('takes the first letter of each name', () => {
    expect(initialsOf('Bob Carter')).toBe('BC');
    expect(initialsOf('Randy  Schlichting')).toBe('RS');
  });
});
