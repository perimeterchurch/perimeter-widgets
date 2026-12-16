import { useMutation, type UseMutationResult } from '@tanstack/react-query';
import { useApiClient } from '@perimeter/widget-runtime';

/** The people a note can be sent to, as perimeter-api names them. */
export type CelebrationHonoree = 'bob-carter' | 'randy-schlichting';

/** The body of `POST /api/celebration-notes`. */
export interface CelebrationNote {
  honoree: CelebrationHonoree;
  /** 1–2000 characters; the endpoint enforces the same limits. */
  message: string;
  anonymous: boolean;
}

/**
 * Send a celebration note to perimeter-api, which needs a signed-in member and
 * writes the note to Ministry Platform as a Staff Only feedback entry. Nothing
 * is read back, so there is no query to invalidate. Kept in the widget rather
 * than @perimeter/api-hooks so adding this widget changes no shared package.
 */
export function useSubmitCelebrationNote(): UseMutationResult<void, Error, CelebrationNote> {
  const client = useApiClient();
  return useMutation({
    mutationFn: async (note: CelebrationNote) => {
      const res = await client.fetch('/api/celebration-notes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(note),
      });
      if (!res.ok) throw new Error(`Celebration note request failed: ${res.status}`);
    },
  });
}
