import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useApiClient, useAuthSubject } from '@perimeter/widget-runtime';
import { ApiError, type FetchClient } from '../internal/fetch-json';

/**
 * The photo bytes, or null when the leader has no photo on file (or the pledge
 * is not a leader on one of the caller's trips — the API answers both with a
 * 404 and the widget treats them the same).
 */
async function fetchLeaderPhoto(client: FetchClient, pledgeId: number): Promise<Blob | null> {
  const res = await client.fetch(`/api/missions/my-trips/leaders/${pledgeId}/image`);
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status, `Leader photo request failed: ${res.status}`);
  return res.blob();
}

/**
 * A trip leader's photo for the my-missions Leaders strip, as an object URL
 * ready for `<img src>`, or null while loading, when there is no photo, or on
 * error.
 *
 * `GET /api/missions/my-trips/leaders/{pledgeId}/image` is authenticated and
 * scoped to the caller's own trips, and an `<img>` cannot send the bearer
 * token — so the bytes come through the api-client like every other call and
 * are handed to the `<img>` as a blob URL. The URL is revoked when the photo
 * changes or the component unmounts.
 *
 * A photo is decorative, so a failure is not retried and never surfaces as an
 * error: the avatar just stays empty.
 *
 * The cache entry is keyed by the signed-in person as well as the pledge, so
 * a photo one person was allowed to see is never reused for someone else who
 * signs in on the same page. Signed out, nothing is fetched.
 */
export function useMyTripLeaderPhoto(pledgeId: number): string | null {
  const client = useApiClient();
  const subject = useAuthSubject();
  const { data } = useQuery({
    queryKey: ['my-trip-leader-photo', subject, pledgeId],
    enabled: subject !== null,
    queryFn: () => fetchLeaderPhoto(client, pledgeId),
    staleTime: 60 * 60 * 1000,
    retry: false,
  });

  const [url, setUrl] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!data) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(data);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [data]);

  return url;
}
