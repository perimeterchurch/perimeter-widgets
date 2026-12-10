import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthSubject } from '../hooks/use-auth-subject';

export function makeWidgetQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false },
    },
  });
}

/** For `auth: 'none'` widgets: one client for the life of the mount. */
export function QueryProvider(props: {
  client: QueryClient;
  children: React.ReactNode;
}): React.JSX.Element {
  return <QueryClientProvider client={props.client}>{props.children}</QueryClientProvider>;
}

/**
 * For widgets that may hold a member's own data (`auth: 'required'` or
 * `'optional'`): one QueryClient and one widget tree per signed-in person.
 *
 * When a signed-in person goes away (sign-out, or a different account signing
 * in on the same open page) the old client's requests are cancelled and its
 * cache cleared, and the widget remounts on a fresh client. Remounting matters
 * as much as the cache: widgets copy member data into their own state (event
 * registration prefills the member's contact details), and only a remount
 * clears that. Signing in from signed-out keeps the tree, because a signed-out
 * tree holds no member data and may hold state the page cannot rebuild (event
 * registration's payment return, whose `?token=` is already stripped from the
 * URL). A token refresh for the same person changes nothing.
 *
 * Must sit outside AuthGate: a required widget's children unmount on sign-out,
 * and anything tracking the person inside them would miss the change.
 */
export function SubjectScopedQueryProvider(props: {
  children: React.ReactNode;
}): React.JSX.Element {
  const subject = useAuthSubject();
  const [scoped, setScoped] = React.useState(() => ({
    subject,
    generation: 0,
    client: makeWidgetQueryClient(),
  }));

  let current = scoped;
  if (scoped.subject !== subject) {
    current =
      scoped.subject === null
        ? { ...scoped, subject }
        : { subject, generation: scoped.generation + 1, client: makeWidgetQueryClient() };
    setScoped(current);
  }

  const previous = React.useRef(current.client);
  React.useEffect(() => {
    const old = previous.current;
    previous.current = current.client;
    if (old !== current.client) discard(old);
  }, [current.client]);

  // Nothing one member fetched outlives the widget.
  React.useEffect(() => () => discard(previous.current), []);

  return (
    <QueryClientProvider client={current.client}>
      <React.Fragment key={current.generation}>{props.children}</React.Fragment>
    </QueryClientProvider>
  );
}

function discard(client: QueryClient): void {
  void client.cancelQueries();
  client.clear();
}
