import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('../../lib/transport', () => ({
  isServerMode: () => true,
  isTauri: () => false,
  getTransportMode: () => 'server',
}));

vi.mock('../../lib/server-client', () => ({
  historyFor: vi.fn(),
}));

import { useServiceHistory } from '../useServiceHistory';
import { historyFor } from '../../lib/server-client';

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useServiceHistory', () => {
  beforeEach(() => {
    vi.mocked(historyFor).mockReset();
  });

  it('loads the first page and exposes samples', async () => {
    vi.mocked(historyFor).mockResolvedValue([
      { at: 1000, health: 'ok', stats: [{ index: 0, label: 'x', value: 1, unit: '' }] },
    ]);

    const { result } = renderHook(() => useServiceHistory('svc-1'), { wrapper });

    await waitFor(() => expect(result.current.samples).toHaveLength(1));
    expect(historyFor).toHaveBeenCalledWith('svc-1', 50, 0);
    expect(result.current.hasNextPage).toBe(false);
  });

  it('fetches the next page when loadMore is called', async () => {
    vi.mocked(historyFor)
      .mockResolvedValueOnce(
        Array.from({ length: 50 }, (_, i) => ({
          at: 1000 + i,
          health: 'ok' as const,
          stats: [],
        }))
      )
      .mockResolvedValueOnce([{ at: 2000, health: 'warn', stats: [] }]);

    const { result } = renderHook(() => useServiceHistory('svc-1'), { wrapper });

    await waitFor(() => expect(result.current.samples).toHaveLength(50));
    expect(result.current.hasNextPage).toBe(true);

    await act(async () => {
      await result.current.fetchNextPage();
    });

    await waitFor(() => expect(result.current.samples).toHaveLength(51));
    expect(historyFor).toHaveBeenLastCalledWith('svc-1', 50, 50);
  });

  it('stops pagination when a page has fewer than 50 items', async () => {
    vi.mocked(historyFor).mockResolvedValue([{ at: 1000, health: 'ok', stats: [] }]);

    const { result } = renderHook(() => useServiceHistory('svc-1'), { wrapper });

    await waitFor(() => expect(result.current.samples).toHaveLength(1));
    expect(result.current.hasNextPage).toBe(false);
  });
});
