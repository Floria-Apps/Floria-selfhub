import { META } from '@/services/registry';
import { serviceDisplayName } from '@/lib/service';
import type { ServiceConfig } from '@/services/types';
import type { SnapshotState } from '@/hooks/snapshot-cache';

import type { Service } from './types';

export function toServiceViewModel(
  service: ServiceConfig | undefined,
  snapshotMap: Map<string, SnapshotState>
): Service | undefined {
  if (!service) return undefined;

  const state = snapshotMap.get(service.id);
  const meta = META[service.type];

  return {
    id: service.id,
    name: serviceDisplayName(service),
    alias: service.alias,
    type: service.type,
    typeLabel: meta.label,
    icon: meta.icon,
    logo: meta.logo,
    color: meta.color,
    baseUrl: service.baseUrl,
    group: service.group,
    favorite: service.favorite,
    monitoringPaused: service.monitoringPaused,
    alertsEnabled: service.alertsEnabled,
    health: state?.error ? 'bad' : (state?.data?.health ?? state?.persistedHealth ?? 'loading'),
    error: state?.error ?? state?.persistedError,
    lastCheckedAt: state?.persistedUpdatedAt ?? state?.updatedAt,
    lastSuccessAt:
      state?.persistedLastSuccessAt ??
      (state?.data
        ? state.updatedAt
        : state?.persistedHealth !== 'bad'
          ? state?.persistedUpdatedAt
          : undefined),
    responseTimeMs: state?.persistedResponseTimeMs,
    stats: state?.data?.stats,
    actions: [],
  };
}
