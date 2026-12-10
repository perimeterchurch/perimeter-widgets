import { describe, it, expect } from 'vitest';
import * as React from 'react';
import { render, screen, act } from '@testing-library/react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { AuthProvider as IAuth } from '@perimeter/auth';
import { AuthProviderProvider } from '../src/providers/auth-provider';
import { SubjectScopedQueryProvider } from '../src/providers/query-provider';

function jwt(sub: string, n = 0): string {
  const encode = (v: unknown) =>
    btoa(JSON.stringify(v)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${encode({ alg: 'RS256' })}.${encode({ sub, n })}.sig`;
}

function fakeAuth(initial: string | null): IAuth & { _emit: (t: string | null) => void } {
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
    _emit: (t) => {
      token = t;
      listeners.forEach((cb) => cb(t));
    },
  };
}

const clients: QueryClient[] = [];

function Probe({ value }: { value: string }): React.JSX.Element {
  const client = useQueryClient();
  if (!clients.includes(client)) clients.push(client);
  const { data } = useQuery({ queryKey: ['private'], queryFn: () => value, staleTime: Infinity });
  return <div>{data ?? 'loading'}</div>;
}

function setup(auth: IAuth, value: { current: string }) {
  function App(): React.JSX.Element {
    return <Probe value={value.current} />;
  }
  return render(
    <AuthProviderProvider value={auth}>
      <SubjectScopedQueryProvider>
        <App />
      </SubjectScopedQueryProvider>
    </AuthProviderProvider>,
  );
}

describe('SubjectScopedQueryProvider', () => {
  it('drops cached data when a different person signs in', async () => {
    clients.length = 0;
    const auth = fakeAuth(jwt('alice'));
    const value = { current: 'alice data' };
    setup(auth, value);
    expect(await screen.findByText('alice data')).toBeInTheDocument();
    const aliceClient = clients[0];
    expect(aliceClient).toBeDefined();

    value.current = 'bob data';
    act(() => auth._emit(jwt('bob')));

    expect(await screen.findByText('bob data')).toBeInTheDocument();
    expect(screen.queryByText('alice data')).toBeNull();
    expect(clients.length).toBe(2);
    expect(aliceClient?.getQueryCache().getAll()).toHaveLength(0);
  });

  it('keeps the cache across a token refresh for the same person', async () => {
    clients.length = 0;
    const auth = fakeAuth(jwt('alice', 1));
    const value = { current: 'first answer' };
    setup(auth, value);
    expect(await screen.findByText('first answer')).toBeInTheDocument();

    value.current = 'second answer';
    act(() => auth._emit(jwt('alice', 2)));

    expect(screen.getByText('first answer')).toBeInTheDocument();
    expect(clients.length).toBe(1);
  });

  it('drops cached data on sign-out', async () => {
    clients.length = 0;
    const auth = fakeAuth(jwt('alice'));
    const value = { current: 'alice data' };
    setup(auth, value);
    expect(await screen.findByText('alice data')).toBeInTheDocument();
    const aliceClient = clients[0];
    expect(aliceClient).toBeDefined();

    value.current = 'anonymous data';
    act(() => auth._emit(null));

    expect(await screen.findByText('anonymous data')).toBeInTheDocument();
    expect(aliceClient?.getQueryCache().getAll()).toHaveLength(0);
  });
});
