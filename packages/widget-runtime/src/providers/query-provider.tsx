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

export function QueryProvider(props: {
  client: QueryClient;
  children: React.ReactNode;
}): React.JSX.Element {
  return <QueryClientProvider client={props.client}>{props.children}</QueryClientProvider>;
}

/**
 * One QueryClient per signed-in person. When the person changes (sign-out,
 * or a different account signing in on the same open page) the old client's
 * requests are cancelled, its cache is dropped, and the widget remounts on a
 * fresh client, so nothing fetched for one person is shown to the next. A
 * token refresh for the same person keeps the client.
 */
export function SubjectScopedQueryProvider(props: {
  children: React.ReactNode;
}): React.JSX.Element {
  const subject = useAuthSubject();
  const [scoped, setScoped] = React.useState(() => ({
    subject,
    client: makeWidgetQueryClient(),
  }));

  let current = scoped;
  if (scoped.subject !== subject) {
    current = { subject, client: makeWidgetQueryClient() };
    setScoped(current);
  }

  const previous = React.useRef(current.client);
  React.useEffect(() => {
    const old = previous.current;
    previous.current = current.client;
    if (old !== current.client) discard(old);
  }, [current.client]);

  // Drop the last client's cache when the widget itself goes away.
  React.useEffect(() => () => discard(previous.current), []);

  return (
    <QueryClientProvider client={current.client}>
      <React.Fragment key={current.subject ?? 'signed-out'}>{props.children}</React.Fragment>
    </QueryClientProvider>
  );
}

function discard(client: QueryClient): void {
  void client.cancelQueries();
  client.clear();
}
