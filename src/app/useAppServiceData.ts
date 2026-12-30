import { useEffect, useMemo, useState } from 'react';
import { buildAvailabilitySeries, type HistorySample } from '@/lib/history';
import { useServicesSnapshotMap } from '@/hooks/useServiceSnapshot';
import type { ServiceConfig } from '@/services/types';
import type { LastServiceState } from '@/stores/snapshot-types';
import type { SnapshotState } from '@/hooks/snapshot-cache';
import { toServiceViewModel } from '@/views/shared/service-view-model';
import type { Service } from '@/views/shared/types';

type AppServiceDataOptions = {
  services: ServiceConfig[];
  history: Record<string, HistorySample[]>;
  lastStates: Record<string, LastServiceState>;
  activeService?: ServiceConfig;
};

export function useAppServiceData({
  services,
  history,
  lastStates,
  activeService,
}: AppServiceDataOptions) {
  const rawSnapshotMap = useServicesSnapshotMap(services);
  const snapshotMap = useMemo(() => {
    const map = new Map(rawSnapshotMap);
    for (const [id, state] of map) {
      const persisted = lastStates[id];
      if (persisted) {
        map.set(id, {
          ...state,
          ...(!state.data && !state.error
            ? {
                persistedHealth: persisted.health,
                persistedError: persisted.error,
              }
            : {}),
          persistedUpdatedAt: persisted.updatedAt,
          persistedLastSuccessAt: persisted.lastSuccessAt,
          persistedResponseTimeMs: persisted.responseTimeMs,
        });
      }
    }

    for (const service of services) {
      if (map.has(service.id)) continue;
      const persisted = lastStates[service.id];
      if (!persisted) continue;
      const state: SnapshotState = {
        loading: true,
        persistedHealth: persisted.health,
        persistedError: persisted.error,
        persistedUpdatedAt: persisted.updatedAt,
        persistedLastSuccessAt: persisted.lastSuccessAt,
        persistedResponseTimeMs: persisted.responseTimeMs,
      };
      map.set(service.id, state);
    }
    return map;
  }, [rawSnapshotMap, lastStates, services]);
  const list = useMemo(
    () =>
      services
        .map((service) => toServiceViewModel(service, snapshotMap))
        .filter((service): service is Service => !!service),
    [services, snapshotMap]
  );
  const [currentHour, setCurrentHour] = useState(() => Math.floor(Date.now() / 3_600_000));
  useEffect(() => {
    const delay = 3_600_000 - (Date.now() % 3_600_000) + 1;
    const timer = setTimeout(() => setCurrentHour(Math.floor(Date.now() / 3_600_000)), delay);
    return () => clearTimeout(timer);
  }, [currentHour]);
  const availability = useMemo(
    () => buildAvailabilitySeries(services, (id) => history[id] ?? [], currentHour * 3_600_000),
    [services, history, currentHour]
  );
  const focused = activeService ? toServiceViewModel(activeService, snapshotMap) : undefined;

  return { list, focused, availability };
}
