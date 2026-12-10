import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockFetch = vi.fn();
vi.mock('@perimeter/widget-runtime', () => ({
  useApiClient: () => ({ fetch: mockFetch }),
}));

import { useMyTripLeaderPhoto } from '../../src/missions/use-my-trip-leader-photo';

function wrap(qc = new QueryClient()) {
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

const QUERY_KEY = ['my-trip-leader-photo', 9101];

const createObjectURL = vi.fn((_: Blob) => 'blob:leader-photo');
const revokeObjectURL = vi.fn();

beforeEach(() => {
  mockFetch.mockReset();
  createObjectURL.mockClear();
  revokeObjectURL.mockClear();
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useMyTripLeaderPhoto', () => {
  it('fetches the authenticated leader route through the api-client', async () => {
    mockFetch.mockResolvedValue(new Response(new Blob(['jpeg']), { status: 200 }));
    const { result } = renderHook(() => useMyTripLeaderPhoto(9101), { wrapper: wrap() });

    await waitFor(() => expect(result.current).toBe('blob:leader-photo'));
    expect(mockFetch).toHaveBeenCalledWith('/api/missions/my-trips/leaders/9101/image');
    expect(createObjectURL).toHaveBeenCalledTimes(1);
  });

  it('is null for a leader with no photo (404)', async () => {
    mockFetch.mockResolvedValue(new Response(null, { status: 404 }));
    const qc = new QueryClient();
    const { result } = renderHook(() => useMyTripLeaderPhoto(9101), { wrapper: wrap(qc) });

    // Wait for the query to settle, not just for the request to start.
    await waitFor(() => expect(qc.getQueryState(QUERY_KEY)?.status).toBe('success'));
    expect(qc.getQueryData(QUERY_KEY)).toBeNull();
    expect(result.current).toBeNull();
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it('is null, not an error, when the request fails, and does not retry', async () => {
    mockFetch.mockResolvedValue(new Response(null, { status: 500 }));
    const qc = new QueryClient();
    const { result } = renderHook(() => useMyTripLeaderPhoto(9101), { wrapper: wrap(qc) });

    // With React Query's default retries the query would still be pending
    // (first retry after ~1s), so reaching 'error' here proves retry: false.
    await waitFor(() => expect(qc.getQueryState(QUERY_KEY)?.status).toBe('error'), {
      timeout: 500,
    });
    expect(result.current).toBeNull();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('revokes the object URL on unmount', async () => {
    mockFetch.mockResolvedValue(new Response(new Blob(['jpeg']), { status: 200 }));
    const { result, unmount } = renderHook(() => useMyTripLeaderPhoto(9101), {
      wrapper: wrap(),
    });
    await waitFor(() => expect(result.current).toBe('blob:leader-photo'));

    unmount();

    expect(revokeObjectURL).toHaveBeenCalledWith('blob:leader-photo');
  });
});
