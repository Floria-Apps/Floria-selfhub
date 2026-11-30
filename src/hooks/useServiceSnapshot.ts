import { useMemo } from 'react';
import { useQuery, useQueries, useQueryClient } from '@tanstack/react-query';
import type { ServiceConfig } from '@/services/types';
import { snapshotQueryKey } from '@/lib/query';
import type { SnapshotState } from './snapshot-cache';
import { useSnapshots } from '@/stores/snapshots';
import { useUi } from '@/stores/ui';

export { SNAPSHOT_QUERY_KEY, snapshotQueryKey } from '@/lib/query';

interface UseSnapshotOptions {
  /** Whether to fetch this service's snapshot. Defaults to true when config is provided and not paused. */
  enabled?: boolean;
}

const retry = (failureCount: number, error: unknown) => {
  const err = error as { status?: number };
  if (err?.status === 401 || err?.status === 403) return false;
  return failureCount < 3;
};

const retryDelay = (attemptIndex: number) => Math.min(1000 * 2 ** attemptIndex, 30_000);

/**
 * Hook that wraps a single service snapshot query via TanStack Query.
 * Fetches through the snapshots store so history and notifications stay in sync.
 */
export function useServiceSnapshot(
  config: ServiceConfig | undefined,
  options: UseSnapshotOptions = {}
) {
  const { enabled: enabledOverride } = options;
  const enabled = enabledOverride ?? (config != null && !config.monitoringPaused);
  const refreshSeconds = useUi((state) => state.refreshSeconds);

  return useQuery({
    queryKey: config ? snapshotQueryKey(config.id) : [],
    queryFn: async () => {
      if (!config) throw new Error('No service config');
      return useSnapshots.getState().snapshotFor(config);
    },
    enabled,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    refetchInterval: refreshSeconds > 0 ? refreshSeconds * 1000 : false,
    refetchIntervalInBackground: false,
    retry,
    retryDelay,
  });
}

/**
 * Hook to manually trigger a refresh of a service snapshot.
 */
export function useRefreshSnapshot() {
  const queryClient = useQueryClient();

  return async (serviceId: string) => {
    await queryClient.invalidateQueries({ queryKey: snapshotQueryKey(serviceId) });
    await queryClient.refetchQueries({ queryKey: snapshotQueryKey(serviceId) });
  };
}

export function useServicesSnapshotMap(services: ServiceConfig[]) {
  const refreshSeconds = useUi((state) => state.refreshSeconds);
  const queries = useQueries({
    queries: services.map((config) => ({
      queryKey: snapshotQueryKey(config.id),
      queryFn: async () => useSnapshots.getState().snapshotFor(config),
      enabled: !config.monitoringPaused,
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchInterval: refreshSeconds > 0 ? refreshSeconds * 1000 : false,
      refetchIntervalInBackground: false,
      retry,
      retryDelay,
    })),
  });

  // Stable key derived from the data that actually affects the map, so the
  // memo is not invalidated by a new `queries` array reference every render.
  const queryKey = services
    .map((service, index) => {
      const query = queries[index];
      return `${service.id}:${query.isLoading}:${query.dataUpdatedAt}:${query.error ? (query.error as Error).message : ''}`;
    })
    .join('|');

  return useMemo(() => {
    const map = new Map<string, SnapshotState>();
    services.forEach((service, index) => {
      const query = queries[index];
      map.set(service.id, {
        loading: query.isLoading,
        error: query.error ? (query.error as Error).message : undefined,
        data: query.data,
        updatedAt: query.dataUpdatedAt,
      });
    });
    return map;
  }, [queryKey]); // eslint-disable-line react-hooks/exhaustive-deps
}
