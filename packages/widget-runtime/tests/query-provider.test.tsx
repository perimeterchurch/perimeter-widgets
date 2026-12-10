import { describe, it, expect } from 'vitest';
import * as React from 'react';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { QueryClient, useQuery } from '@tanstack/react-query';
import type { AuthProvider as IAuth } from '@perimeter/auth';
import { AuthProviderProvider } from '../src/providers/auth-provider';
import { QueryProvider } from '../src/providers/query-provider';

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

/** A widget with typed-in state and one cached query. */
function Widget({ answer }: { answer: { current: string } }): React.JSX.Element {
  const [typed, setTyped] = React.useState('');
  const { data } = useQuery({
    queryKey: ['private'],
    queryFn: () => answer.current,
    staleTime: Infinity,
  });
  return (
    <div>
      <input aria-label="name" value={typed} onChange={(e) => setTyped(e.target.value)} />
      <p>{data ?? 'loading'}</p>
    </div>
  );
}

function setup(auth: IAuth, resetOnSubjectChange: boolean) {
  const client = new QueryClient();
  const answer = { current: 'alice data' };
  render(
    <AuthProviderProvider value={auth}>
      <QueryProvider client={client} resetOnSubjectChange={resetOnSubjectChange}>
        <Widget answer={answer} />
      </QueryProvider>
    </AuthProviderProvider>,
  );
  return { client, answer };
}

describe('QueryProvider resetOnSubjectChange', () => {
  it('refetches for the new person when a different person signs in, keeping typed input', async () => {
    const auth = fakeAuth(jwt('alice'));
    const { client, answer } = setup(auth, true);
    expect(await screen.findByText('alice data')).toBeInTheDocument();
    client.setQueryData(['collapsed-trip-photo'], 'alice photo');
    fireEvent.change(screen.getByLabelText('name'), { target: { value: 'half-typed' } });

    answer.current = 'bob data';
    act(() => auth._emit(jwt('bob')));

    expect(await screen.findByText('bob data')).toBeInTheDocument();
    expect(screen.queryByText('alice data')).toBeNull();
    expect(client.getQueryData(['collapsed-trip-photo'])).toBeUndefined();
    expect(screen.getByLabelText('name')).toHaveValue('half-typed');
  });

  it('drops cached data on sign-out', async () => {
    const auth = fakeAuth(jwt('alice'));
    const { answer } = setup(auth, true);
    expect(await screen.findByText('alice data')).toBeInTheDocument();

    answer.current = 'signed-out data';
    act(() => auth._emit(null));

    expect(await screen.findByText('signed-out data')).toBeInTheDocument();
  });

  it('keeps the cache across a token refresh for the same person', async () => {
    const auth = fakeAuth(jwt('alice', 1));
    const { answer } = setup(auth, true);
    expect(await screen.findByText('alice data')).toBeInTheDocument();

    answer.current = 'refetched';
    act(() => auth._emit(jwt('alice', 2)));

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByText('alice data')).toBeInTheDocument();
  });

  it('leaves a public widget alone when the sign-in changes', async () => {
    const auth = fakeAuth(jwt('alice'));
    const { answer } = setup(auth, false);
    expect(await screen.findByText('alice data')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('name'), { target: { value: 'half-typed' } });

    answer.current = 'refetched';
    act(() => auth._emit(null));

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByText('alice data')).toBeInTheDocument();
    expect(screen.getByLabelText('name')).toHaveValue('half-typed');
  });
});
