import { useEffect, useRef, useCallback, useMemo, useState } from 'react';
import { AppButton, Avatar, Badge, AppIconButton, ServiceStatus, Skeleton } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import type { DetailItem, ServiceSnapshot } from '@/services/types';
import type { Service, Translate } from '@/views/shared/types';
import { useServiceSnapshot, useRefreshSnapshot } from '@/hooks/useServiceSnapshot';
import { useServices } from '@/stores/services';
import { useUi } from '@/stores/ui';

interface RightPanelProps {
  service: Service;
  t: Translate;
  onClose: () => void;
  onEdit: () => void;
  onRemove: () => void;
}

function renderDetailItem(item: DetailItem, t: Translate) {
  return (
    <li
      key={item.id}
      className="bg-surface-container-low text-on-surface flex min-w-0 items-center gap-3 rounded-xl p-3"
    >
      {item.imageUrl ? (
        <img
          src={item.imageUrl}
          alt={item.title}
          loading="lazy"
          className="bg-surface-container size-11 shrink-0 rounded-lg object-cover"
        />
      ) : item.icon ? (
        <div className="bg-surface-container text-on-surface grid size-11 shrink-0 place-items-center rounded-xl">
          <Icon icon={item.icon} size={24} />
        </div>
      ) : (
        <Badge
          variant={
            item.status === 'up'
              ? 'success'
              : item.status === 'down'
                ? 'error'
                : item.status === 'warn'
                  ? 'warning'
                  : 'default'
          }
          size="small"
          className="shrink-0"
        >
          .
        </Badge>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-label-large truncate font-medium" title={item.title}>
          {item.title}
        </p>
        {item.subtitle && (
          <p className="text-on-surface-variant text-body-small truncate" title={item.subtitle}>
            {item.subtitle}
          </p>
        )}
        {item.progress != null && (
          <progress
            className="accent-primary mt-1 block h-1 w-full"
            value={Math.max(0, Math.min(1, item.progress))}
            max={1}
            aria-label={t('jf.progress', {
              value: Math.round(Math.max(0, Math.min(1, item.progress)) * 100),
            })}
          />
        )}
      </div>
      {item.favorite && (
        <Icon
          icon="material-symbols:favorite-rounded"
          className="text-on-surface-variant shrink-0 text-base"
          aria-label={t('panel.favorite')}
        />
      )}
      {item.rating != null && (
        <span
          className="text-on-surface-variant text-label-small shrink-0"
          aria-label={t('panel.rating', { rating: item.rating })}
        >
          {item.rating}/5
        </span>
      )}
      {item.trailing && (
        <span
          className="text-on-surface-variant text-body-small max-w-24 truncate"
          title={item.trailing}
        >
          {item.trailing}
        </span>
      )}
    </li>
  );
}

export default function RightPanel({ service, t, onClose, onEdit, onRemove }: RightPanelProps) {
  const [isConfirming, setIsConfirming] = useState(false);
  const confirmTimestampRef = useRef(0);
  const prevServiceIdRef = useRef(service.id);

  // Fetch snapshot data for this service — shares queryKey with ServiceView
  const serviceConfig = useServices((s) => s.list.find((x) => x.id === service.id));
  const snapshot = useServiceSnapshot(serviceConfig);
  const refreshSnapshot = useRefreshSnapshot();
  const monochrome = useUi((s) => s.monochromeServiceIcons);

  const data = snapshot.data as ServiceSnapshot | undefined;
  const error = snapshot.error ? (snapshot.error as Error).message : undefined;
  const loading = snapshot.isLoading;

  // Reset confirmation when service changes (via effect, not during render)
  useEffect(() => {
    if (prevServiceIdRef.current !== service.id) {
      prevServiceIdRef.current = service.id;
      setIsConfirming(false);
    }
  }, [service.id]);

  // Auto-reset after 4s
  useEffect(() => {
    if (!isConfirming) return;
    const timeout = window.setTimeout(() => setIsConfirming(false), 4000);
    return () => window.clearTimeout(timeout);
  }, [isConfirming]);

  const handleRemove = useCallback(() => {
    if (!isConfirming) {
      confirmTimestampRef.current = Date.now();
      setIsConfirming(true);
      return;
    }
    setIsConfirming(false);
    onRemove();
  }, [isConfirming, onRemove]);

  const handleRefresh = useCallback(() => {
    if (!serviceConfig) return;
    void refreshSnapshot(serviceConfig.id);
  }, [serviceConfig, refreshSnapshot]);

  const header = useMemo(
    () => (
      <header className="border-outline-variant/10 flex items-center gap-3 border-b px-4 py-3">
        {monochrome ? (
          <span className="bg-surface-container-high text-on-surface grid size-10 place-items-center rounded-full">
            <Icon icon={service.icon} size={20} />
          </span>
        ) : (
          <Avatar
            src={service.logo}
            alt={service.name}
            size="md"
            rounded={true}
            fallback={service.icon}
          />
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-title-large truncate font-semibold">{service.name}</h2>
          <ServiceStatus
            state={
              snapshot.data?.health === 'bad'
                ? 'bad'
                : snapshot.data?.health === 'warn'
                  ? 'warn'
                  : snapshot.isLoading
                    ? 'loading'
                    : 'ok'
            }
            paused={service.monitoringPaused}
            labels={{
              ok: t('state.ok'),
              warn: t('state.warn'),
              bad: t('state.bad'),
              loading: t('state.loading'),
              paused: t('settings.monitoringPaused'),
            }}
          />
        </div>
        <AppIconButton
          icon="material-symbols:refresh-outline-rounded"
          filledIcon="material-symbols:refresh-rounded"
          label={t('nav.refresh')}
          disabled={loading}
          onClick={handleRefresh}
        />
        <AppIconButton
          icon="material-symbols:close-outline-rounded"
          filledIcon="material-symbols:close-rounded"
          label={t('panel.close')}
          onClick={onClose}
        />
      </header>
    ),
    [
      service,
      loading,
      t,
      handleRefresh,
      snapshot.data?.health,
      snapshot.isLoading,
      onClose,
      monochrome,
    ]
  );

  const staleNotice = useMemo(
    () =>
      error &&
      data &&
      !service.monitoringPaused && (
        <div
          role="status"
          className="bg-error-container text-on-error-container text-body-small mb-3 rounded-xl p-3"
        >
          {t('sv.stale')}
        </div>
      ),
    [error, data, service.monitoringPaused, t]
  );

  const loadingPlaceholder = useMemo(
    () => (
      <div aria-label={t('common.loading')} className="flex flex-col gap-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-10 rounded-lg" />
        ))}
      </div>
    ),
    [t]
  );

  const pausedNotice = useMemo(
    () =>
      service.monitoringPaused && (
        <div
          role="status"
          className="bg-surface-container-high text-on-surface-variant text-body-small rounded-xl p-3"
        >
          {t('settings.monitoringPaused')}
        </div>
      ),
    [service.monitoringPaused, t]
  );

  const errorNotice = useMemo(
    () =>
      error &&
      !service.monitoringPaused && (
        <div
          role="alert"
          className="bg-error-container text-on-error-container text-body-small rounded-xl p-3"
        >
          {t('panel.noData')}
        </div>
      ),
    [error, service.monitoringPaused, t]
  );

  const content = useMemo(() => {
    if (data) {
      return (
        <>
          <h3 className="text-on-surface-variant text-label-large mb-2 font-medium">
            {data.itemsTitle}
          </h3>
          {!data.items.length ? (
            <p className="bg-surface-container text-on-surface-variant rounded-xl px-3 py-4 text-sm">
              {data.emptyText}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {data.items.map((item) => renderDetailItem(item, t))}
            </ul>
          )}
        </>
      );
    }
    if (service.monitoringPaused) return pausedNotice;
    if (error) return errorNotice;
    return loadingPlaceholder;
  }, [data, service.monitoringPaused, error, pausedNotice, errorNotice, loadingPlaceholder, t]);

  const footer = useMemo(
    () => (
      <footer className="border-on-tertiary-container/10 flex gap-2 border-t p-3">
        <AppButton
          variant="tonal"
          icon="material-symbols:edit-rounded"
          className="min-w-0 flex-1"
          onClick={onEdit}
        >
          {t('common.edit')}
        </AppButton>
        <AppButton
          variant={isConfirming ? 'filled' : 'outlined'}
          danger={isConfirming}
          icon="material-symbols:delete-rounded"
          className="min-w-0 flex-1"
          onClick={handleRemove}
        >
          {isConfirming ? t('common.confirm') : t('common.remove')}
        </AppButton>
      </footer>
    ),
    [isConfirming, t, onEdit, handleRemove]
  );

  return (
    <aside
      className="right-panel-container bg-surface-container-high text-on-surface box-border flex h-full w-full min-w-0 flex-col overflow-hidden rounded-[28px]"
      aria-label={t('panel.aria')}
    >
      {header}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {staleNotice}
        {content}
      </div>
      {footer}
    </aside>
  );
}
