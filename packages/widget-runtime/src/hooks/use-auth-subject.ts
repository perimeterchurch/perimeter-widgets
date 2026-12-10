import * as React from 'react';
import { tokenSubject } from '../auth-subject';
import { useAuth } from './use-auth';

/**
 * The signed-in person, as a stable string, or null when signed out. Put it in
 * the query key of any private query so one person's cached answer is never
 * handed to the next person who signs in on the same page.
 */
export function useAuthSubject(): string | null {
  const auth = useAuth();
  const [subject, setSubject] = React.useState(() => tokenSubject(auth.getToken()));

  React.useEffect(() => {
    // Catch a change between the first render and this subscription.
    setSubject(tokenSubject(auth.getToken()));
    return auth.onChange((token) => setSubject(tokenSubject(token)));
  }, [auth]);

  return subject;
}
