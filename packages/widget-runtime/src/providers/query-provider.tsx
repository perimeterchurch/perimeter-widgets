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

/**
 * `resetOnSubjectChange` is for widgets that may read a member's own data
 * (`auth: 'required'` or `'optional'`). Public widgets leave it off so a
 * sign-in change elsewhere on the page never touches them.
 */
export function QueryProvider(props: {
  client: QueryClient;
  resetOnSubjectChange?: boolean;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <QueryClientProvider client={props.client}>
      {props.resetOnSubjectChange ? <SubjectCacheReset client={props.client} /> : null}
      {props.children}
    </QueryClientProvider>
  );
}

/**
 * Drops everything cached for one signed-in person when the person changes:
 * sign-out, or a different account signing in on the same open page. In-flight
 * requests are abandoned, unused cache entries removed, and the queries still
 * on screen reset and refetch under the new sign-in. The widget is not
 * remounted, so what a visitor has typed survives. A token refresh for the
 * same person keeps the cache.
 */
function SubjectCacheReset({ client }: { client: QueryClient }): null {
  const subject = useAuthSubject();
  const last = React.useRef(subject);

  // Layout effect: the reset lands before the browser paints the new sign-in.
  React.useLayoutEffect(() => {
    if (last.current === subject) return;
    last.current = subject;
    void client.cancelQueries();
    client.removeQueries({ type: 'inactive' });
    client.getMutationCache().clear();
    void client.resetQueries();
  }, [client, subject]);

  return null;
}
