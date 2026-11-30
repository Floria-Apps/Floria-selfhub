import { QueryClient } from '@tanstack/react-query';

export const SNAPSHOT_QUERY_KEY = ['service', 'snapshot'] as const;
export const ACTIONS_QUERY_KEY = ['service', 'actions'] as const;

export function snapshotQueryKey(serviceId: string) {
  return [...SNAPSHOT_QUERY_KEY, serviceId] as const;
}

export function actionsQueryKey(serviceId: string) {
  return [...ACTIONS_QUERY_KEY, serviceId] as const;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchIntervalInBackground: false,
      retry: (failureCount: number, error: unknown) => {
        const err = error as { status?: number };
        if (err?.status === 401 || err?.status === 403) return false;
        return failureCount < 3;
      },
      retryDelay: (attemptIndex: number) => Math.min(1000 * 2 ** attemptIndex, 30_000),
    },
  },
});
