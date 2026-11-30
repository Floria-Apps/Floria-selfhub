import { useServiceSnapshot } from '@/hooks/useServiceSnapshot';
import { useServiceActions } from '@/hooks/useServiceActions';
import { useRefreshSnapshot } from '@/hooks/useServiceSnapshot';
import { useServices } from '@/stores/services';
import { useSnapshots } from '@/stores/snapshots';
import { useUi } from '@/stores/ui';
import ServiceHistory from '@/views/service/ServiceHistory';
import { Avatar, AppButton, ServiceStatus, AppCallout, Skeleton } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Service, Translate } from '@/views/shared/types';
import { displayName, identityTranslate } from '@/views/shared/types';

export type ServiceViewProps = {
  service: Service;
  hideAddresses?: boolean;
  showTips?: boolean;
  panelOpen?: boolean;
  t?: Translate;
  onEdit?: (id: string) => void;
};

export default function ServiceView({
  service,
  hideAddresses,
  showTips,
  panelOpen,
  t = identityTranslate,
  onEdit,
}: ServiceViewProps) {
  const [nowValue, setNowValue] = useState(Date.now);
  const monochrome = useUi((s) => s.monochromeServiceIcons);
  useEffect(() => {
    const timer = setInterval(() => setNowValue(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  // Fetch snapshot and actions for this specific service via TanStack Query
  const serviceConfig = useServices((state) => state.list.find((item) => item.id === service.id));
  const snapshot = useServiceSnapshot(serviceConfig);
  const actionsQuery = useServiceActions(serviceConfig);
  const refreshSnapshot = useRefreshSnapshot();

  // Derive runtime state from hooks, falling back to props for display info
  const health =
    snapshot.data?.health ??
    (snapshot.isLoading ? 'loading' : service.health === 'paused' ? 'loading' : service.health);
  const error = snapshot.error ? (snapshot.error as Error).message : service.error;
  const stats = snapshot.data?.stats;
  const actions = useMemo(() => actionsQuery.data ?? [], [actionsQuery.data]);

  const handleRefresh = useCallback(() => {
    if (!serviceConfig) return;
    void refreshSnapshot(serviceConfig.id);
  }, [serviceConfig, refreshSnapshot]);

  const handleAction = useCallback(
    (actionId: string) => {
      const action = actions.find((a) => a.id === actionId);
      if (!action) return;
      void useSnapshots.getState().runAction(service.id, action);
    },
    [actions, service.id]
  );

  return (
    <main className="mx-auto max-w-5xl">
      <header className="mb-6 flex flex-wrap items-center gap-5">
        {monochrome ? (
          <span className="bg-surface-container-high text-on-surface grid size-12 place-items-center rounded-full">
            <Icon icon={service.icon} size={24} />
          </span>
        ) : (
          <Avatar
            src={service.logo}
            alt={displayName(service)}
            size="lg"
            rounded={true}
            fallback={service.icon}
          />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-3xl font-semibold tracking-tight">{displayName(service)}</h1>
          <p className="text-on-surface-variant mt-1 truncate text-sm">
            {hideAddresses ? service.typeLabel : `${service.typeLabel}, ${service.baseUrl}`}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ServiceStatus
            state={health}
            paused={service.monitoringPaused}
            labels={{
              ok: t('state.ok'),
              warn: t('state.warn'),
              bad: t('state.bad'),
              loading: t('state.loading'),
              paused: t('settings.monitoringPaused'),
            }}
          />
          {snapshot.dataUpdatedAt && (
            <span className="text-on-surface-variant text-xs">
              {t('sv.updated', { ago: formatRelativeTime(nowValue - snapshot.dataUpdatedAt) })}
            </span>
          )}
        </div>
      </header>

      {/* Ações rápidas */}
      {!!actions.length && (
        <div className="mt-6 mb-6 flex flex-wrap gap-2">
          {actions.map((a) => (
            <AppButton
              key={a.id}
              variant="tonal"
              icon={a.icon}
              onClick={() => void handleAction(a.id)}
            >
              {a.label}
            </AppButton>
          ))}
        </div>
      )}

      {/* Aviso de pausado */}
      {service.monitoringPaused && (
        <AppCallout
          variant="surface"
          icon="material-symbols:pause-circle-rounded"
          className="mt-6 mb-6"
        >
          {t('settings.monitoringPaused')}
        </AppCallout>
      )}

      {/* Aviso de erro */}
      {error && !service.monitoringPaused && (
        <AppCallout variant="error" icon="material-symbols:error-rounded" className="mt-6 mb-6">
          <h2 className="mb-2 font-semibold">{t('sv.errTitle')}</h2>
          <div className="flex flex-wrap items-center gap-4">
            <p className="min-w-0 flex-1">{error}</p>
            <AppButton
              variant="outlined"
              icon="material-symbols:edit-rounded"
              onClick={() => onEdit?.(service.id)}
            >
              {t('service.edit')}
            </AppButton>
            <AppButton
              variant="filled"
              icon="material-symbols:refresh-rounded"
              onClick={handleRefresh}
            >
              {t('sv.retry')}
            </AppButton>
          </div>
        </AppCallout>
      )}

      {/* Stats */}
      {stats?.length ? (
        <div className="mt-6 mb-6 grid grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))] gap-3">
          {stats.map((stat) => (
            <article
              key={stat.label}
              className="bg-surface-container border-outline-variant/20 shadow-elevation-1 min-h-36 rounded-3xl border p-5"
            >
              <p className="text-on-surface-variant text-sm">{stat.label}</p>
              <p className="text-on-surface mt-3 text-2xl font-semibold">{stat.value}</p>
            </article>
          ))}
        </div>
      ) : snapshot.isLoading && !service.monitoringPaused ? (
        <div
          className="mt-6 mb-6 grid grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))] gap-3"
          aria-busy="true"
          aria-label={t('state.loading')}
        >
          {[0, 1, 2, 3].map((n) => (
            <Skeleton key={n} className="min-h-36 rounded-3xl" />
          ))}
        </div>
      ) : null}

      <ServiceHistory serviceId={service.id} now={nowValue} t={t} />

      {showTips && stats?.length && !panelOpen && (
        <p className="text-on-surface-variant mt-6 text-sm">
          {t('sv.panelHint', { title: service.typeLabel })}
        </p>
      )}
    </main>
  );
}

function formatRelativeTime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}
