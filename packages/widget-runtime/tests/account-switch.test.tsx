// Through mount() and AuthGate: what one member saw must not reach the next
// member who signs in on the same open page.
import { describe, it, expect, beforeEach } from 'vitest';
import * as React from 'react';
import { act, waitFor } from '@testing-library/react';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import type { AuthProvider } from '@perimeter/auth';
import { defineWidget, type AuthMode } from '../src/define-widget';
import { mount } from '../src/mount';
import { clearStyleCache } from '../src/styling';

beforeEach(() => clearStyleCache());

function jwt(sub: string, n = 0): string {
  const encode = (v: unknown) =>
    btoa(JSON.stringify(v)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${encode({ alg: 'RS256' })}.${encode({ sub, n })}.sig`;
}

function fakeAuth(initial: string | null): AuthProvider & { emit: (t: string | null) => void } {
  const listeners = new Set<(t: string | null) => void>();
  let token = initial;
  return {
    getToken: () => token,
    isAuthenticated: () => token !== null,
    onChange: (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    emit: (t) => {
      token = t;
      listeners.forEach((cb) => cb(t));
    },
  };
}

/**
 * A widget that caches a private answer and, like event registration, copies
 * it into its own state (the "prefill"), next to a field the visitor types in.
 */
function makeWidget(auth: AuthMode, server: { answer: string; calls: number }) {
  return defineWidget({
    name: `switch-${auth}`,
    auth,
    schema: z.object({}),
    App: () => {
      const { data } = useQuery({
        queryKey: ['private'],
        queryFn: () => {
          server.calls += 1;
          return server.answer;
        },
      });
      const [prefill, setPrefill] = React.useState('');
      const [typed, setTyped] = React.useState('');
      React.useEffect(() => {
        if (data && !prefill) setPrefill(data);
      }, [data, prefill]);
      return (
        <div>
          <p data-testid="data">{data ?? 'loading'}</p>
          <p data-testid="prefill">{prefill}</p>
          <input data-testid="typed" value={typed} onChange={(e) => setTyped(e.target.value)} />
          <button data-testid="type" onClick={() => setTyped('half-typed')} />
        </div>
      );
    },
  });
}

function text(host: HTMLElement, id: string): string | null | undefined {
  return host.shadowRoot?.querySelector(`[data-testid="${id}"]`)?.textContent;
}

function setup(mode: AuthMode, token: string | null) {
  const server = { answer: 'alice data', calls: 0 };
  const auth = fakeAuth(token);
  const host = document.createElement('div');
  document.body.appendChild(host);
  const handle = mount(host, makeWidget(mode, server), '', { authFactory: () => auth });
  return { server, auth, host, handle };
}

describe('account switches', () => {
  it('a required widget never shows member A data to member B after sign-out', async () => {
    const { server, auth, host, handle } = setup('required', jwt('alice'));
    await waitFor(() => expect(text(host, 'prefill')).toBe('alice data'));

    act(() => auth.emit(null));
    await waitFor(() => expect(text(host, 'data')).toBeUndefined());

    server.answer = 'bob data';
    act(() => auth.emit(jwt('bob')));

    await waitFor(() => expect(text(host, 'data')).toBe('bob data'));
    expect(text(host, 'prefill')).toBe('bob data');
    expect(server.calls).toBe(2);
    handle.unmount();
    host.remove();
  });

  it('an optional widget drops member A prefilled state when member B signs in', async () => {
    const { server, auth, host, handle } = setup('optional', jwt('alice'));
    await waitFor(() => expect(text(host, 'prefill')).toBe('alice data'));

    // Signed out, the API answers with nothing private.
    server.answer = 'anonymous data';
    act(() => auth.emit(null));
    await waitFor(() => expect(text(host, 'prefill')).toBe('anonymous data'));

    server.answer = 'bob data';
    act(() => auth.emit(jwt('bob')));
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(host.shadowRoot?.textContent).not.toContain('alice data');
    handle.unmount();
    host.remove();
  });

  it('signing in from signed-out keeps the widget state', async () => {
    const { server, auth, host, handle } = setup('optional', null);
    await waitFor(() => expect(text(host, 'prefill')).toBe('alice data'));
    act(() => {
      (host.shadowRoot?.querySelector('[data-testid="type"]') as HTMLButtonElement).click();
    });

    act(() => auth.emit(jwt('alice')));
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(
      (host.shadowRoot?.querySelector('[data-testid="typed"]') as HTMLInputElement).value,
    ).toBe('half-typed');
    expect(server.calls).toBe(1);
    handle.unmount();
    host.remove();
  });

  it('a token refresh for the same member keeps the cache and the state', async () => {
    const { server, auth, host, handle } = setup('required', jwt('alice', 1));
    await waitFor(() => expect(text(host, 'prefill')).toBe('alice data'));
    act(() => {
      (host.shadowRoot?.querySelector('[data-testid="type"]') as HTMLButtonElement).click();
    });

    act(() => auth.emit(jwt('alice', 2)));
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(server.calls).toBe(1);
    expect(
      (host.shadowRoot?.querySelector('[data-testid="typed"]') as HTMLInputElement).value,
    ).toBe('half-typed');
    handle.unmount();
    host.remove();
  });

  it('a public widget ignores sign-in changes and keeps what the visitor typed', async () => {
    const { server, auth, host, handle } = setup('none', null);
    await waitFor(() => expect(text(host, 'data')).toBe('alice data'));
    act(() => {
      (host.shadowRoot?.querySelector('[data-testid="type"]') as HTMLButtonElement).click();
    });

    act(() => auth.emit(jwt('bob')));
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(server.calls).toBe(1);
    expect(
      (host.shadowRoot?.querySelector('[data-testid="typed"]') as HTMLInputElement).value,
    ).toBe('half-typed');
    handle.unmount();
    host.remove();
  });
});
