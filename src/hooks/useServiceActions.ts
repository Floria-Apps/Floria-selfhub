import { useQuery } from '@tanstack/react-query';
import { createAdapter } from '@/services/registry';
import type { ServiceAction, ServiceConfig } from '@/services/types';
import { actionsQueryKey } from '@/lib/query';

export { ACTIONS_QUERY_KEY, actionsQueryKey } from '@/lib/query';

/**
 * Hook for service actions (loaded once per service config).
 */
export function useServiceActions(config: ServiceConfig | undefined) {
  return useQuery({
    queryKey: config ? actionsQueryKey(config.id) : [],
    queryFn: async () => {
      if (!config) return [] as ServiceAction[];
      const adapter = await createAdapter(config);
      return adapter.actions ?? [];
    },
    enabled: !!config,
    staleTime: Infinity,
    gcTime: 5 * 60_000,
  });
}
