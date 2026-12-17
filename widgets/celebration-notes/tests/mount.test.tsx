/// <reference types="@testing-library/jest-dom/vitest" />
// Through the real mount(): the runtime remounts an `auth: 'optional'` widget
// when its signed-in person goes away, so state kept only in React is lost.
// These cases render the widget the way a page does to prove the note in
// progress survives that.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  act,
  fireEvent,
  waitFor,
  within,
  type BoundFunctions,
  type queries,
} from '@testing-library/react';
import type { AuthProvider } from '@perimeter/auth';
import { mount, type MountedWidget } from '@perimeter/widget-runtime';
import widget from '../src/widget';

function jwt(sub: string): string {
  const encode = (v: unknown): string =>
    btoa(JSON.stringify(v)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${encode({ alg: 'RS256' })}.${encode({ sub })}.sig`;
}

function fakeAuth(initial: string | null): AuthProvider & { emit: (t: string | null) => void } {
  let token = initial;
  const listeners = new Set<(t: string | null) => void>();
  return {
    getToken: () => token,
    isAuthenticated: () => token !== null,
    onChange: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    emit: (next) => {
      token = next;
      listeners.forEach((cb) => cb(next));
    },
  };
}

let host: HTMLElement;
let handle: MountedWidget | null = null;

/** Queries scoped to the widget's shadow root, which `screen` can't see into. */
type WidgetView = BoundFunctions<typeof queries>;

function mountWidget(auth: AuthProvider): WidgetView {
  host = document.createElement('div');
  document.body.appendChild(host);
  handle = mount(host, widget, '', { authFactory: () => auth });
  return within(host.shadowRoot as unknown as HTMLElement);
}

async function writeToRandy(view: WidgetView, text: string): Promise<void> {
  fireEvent.click(await view.findByRole('button', { name: /write a note to randy schlichting/i }));
  fireEvent.change(view.getByLabelText('Your note'), { target: { value: text } });
  fireEvent.click(view.getByRole('checkbox', { name: /send anonymously/i }));
}

beforeEach(() => sessionStorage.clear());

afterEach(() => {
  handle?.unmount();
  handle = null;
  host.remove();
});

describe('celebration-notes mounted on a page', () => {
  it('keeps the note through a session that ends mid-note, for the same person', async () => {
    const auth = fakeAuth(jwt('alice'));
    const view = mountWidget(auth);
    await writeToRandy(view, 'Thank you for everything!');

    act(() => auth.emit(null));
    expect(await view.findByText('Please sign in to send a note.')).toBeInTheDocument();
    expect(view.getByText('To Randy Schlichting')).toBeInTheDocument();

    act(() => auth.emit(jwt('alice')));
    await waitFor(() =>
      expect(view.getByLabelText('Your note')).toHaveValue('Thank you for everything!'),
    );
    expect(view.getByRole('checkbox', { name: /send anonymously/i })).toBeChecked();
  });

  it('gives someone else who signs in the same person to write to, but not the note', async () => {
    const auth = fakeAuth(jwt('alice'));
    const view = mountWidget(auth);
    await writeToRandy(view, "Alice's words");

    act(() => auth.emit(null));
    await view.findByText('Please sign in to send a note.');
    act(() => auth.emit(jwt('bob')));

    await waitFor(() => expect(view.getByLabelText('Your note')).toHaveValue(''));
    expect(view.getByText('To Randy Schlichting')).toBeInTheDocument();
    expect(host.shadowRoot?.textContent).not.toContain("Alice's words");
  });

  it("doesn't bring back a note that was sent when the session ended mid-send", async () => {
    // The request is still on its way when the session ends.
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined)),
    );
    const auth = fakeAuth(jwt('alice'));
    const view = mountWidget(auth);
    await writeToRandy(view, 'Thank you for everything!');
    fireEvent.click(view.getByRole('button', { name: 'Send note' }));

    // The note left with the request, so the remount has nothing to reopen.
    act(() => auth.emit(null));
    await waitFor(() =>
      expect(view.getByRole('button', { name: /write a note to bob carter/i })).toBeInTheDocument(),
    );
    act(() => auth.emit(jwt('alice')));

    await waitFor(() =>
      expect(view.getByRole('button', { name: /write a note to bob carter/i })).toBeInTheDocument(),
    );
    expect(host.shadowRoot?.textContent).not.toContain('Thank you for everything!');
    vi.unstubAllGlobals();
  });

  it('reopens the note after the page reloads from MP signed in', async () => {
    const first = fakeAuth(jwt('alice'));
    await writeToRandy(mountWidget(first), 'Thank you for everything!');
    handle?.unmount();
    host.remove();

    const view = mountWidget(fakeAuth(jwt('alice')));
    await waitFor(() =>
      expect(view.getByLabelText('Your note')).toHaveValue('Thank you for everything!'),
    );
  });
});
