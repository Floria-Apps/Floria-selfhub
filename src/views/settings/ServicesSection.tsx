import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Select, TextField } from '@/components/ui';
import { AppButton, AppIconButton, Avatar, StatusBadge } from '@/components/ui';
import { Section, displayName, type Service, type Translate } from '@/views/shared/types';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/m3e/cn';

// Sub-componente memoizado para renderizar um item de serviço (performance)
const ServiceItem = memo(function ServiceItem({
  s,
  t,
  hideAddresses,
  selectOptions,
  onOpen,
  onEdit,
  onAlias,
  onGroup,
  onOrganize,
  onMonitoring,
  onConfirmRemove,
}: ServiceItemProps) {
  const [alias, setAlias] = useState(s.alias ?? '');
  const [editDetails, setEditDetails] = useState(false);

  useEffect(() => {
    setAlias(s.alias ?? '');
  }, [s.alias]);

  const status = s.monitoringPaused || s.health === 'paused' ? 'paused' : s.health;

  return (
    <li
      className={cn(
        'bg-surface border-outline-variant/60 min-w-0 border-b border-l-2 px-3 py-3 last:border-b-0 sm:px-4',
        s.monitoringPaused ? 'border-l-secondary bg-secondary-container/20' : 'border-l-transparent'
      )}
      style={{ contain: 'layout style paint' }}
    >
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar src={s.logo} alt={displayName(s)} size="md" rounded={true} fallback={s.icon} />
          <button
            type="button"
            onClick={() => onOpen(s.id)}
            className="focus-visible:focus-ring hover:bg-surface-container min-w-0 flex-1 rounded-xl px-2 py-1.5 text-left"
          >
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-title-small block max-w-full min-w-0 truncate font-medium">
                {displayName(s)}
              </span>
              <StatusBadge
                state={status}
                label={t(status === 'paused' ? 'settings.monitoringPaused' : `state.${status}`)}
              />
            </span>
            <span className="text-body-small text-on-surface-variant mt-0.5 block truncate">
              {s.typeLabel}
              {!hideAddresses && `, ${s.baseUrl}`}
            </span>
          </button>
        </div>
        <div
          className="flex shrink-0 items-center justify-end gap-1"
          role="group"
          aria-label={t('settings.serviceActions')}
        >
          <AppIconButton
            icon={
              s.monitoringPaused
                ? 'material-symbols:play-circle-rounded'
                : 'material-symbols:pause-circle-rounded'
            }
            label={t(
              s.monitoringPaused ? 'settings.resumeMonitoring' : 'settings.pauseMonitoring',
              { name: displayName(s) }
            )}
            onClick={() => onMonitoring(s.id, !s.monitoringPaused)}
            pressed={s.monitoringPaused}
            variant={s.monitoringPaused ? 'tonal' : 'standard'}
          />
          <AppIconButton
            icon={
              s.favorite ? 'material-symbols:star-rounded' : 'material-symbols:star-outline-rounded'
            }
            label={t(s.favorite ? 'home.unfavorite' : 'home.favorite', {
              name: displayName(s),
            })}
            onClick={() => onOrganize(s.id, !s.favorite)}
            pressed={s.favorite}
            variant={s.favorite ? 'tonal' : 'standard'}
          />
          <AppIconButton
            icon="material-symbols:edit-rounded"
            label={t('common.edit')}
            onClick={() => onEdit(s.id)}
          />
          <AppIconButton
            icon="material-symbols:delete-rounded"
            label={t('common.remove')}
            onClick={() => onConfirmRemove(s.id)}
            className="text-error hover:bg-error-container hover:text-on-error-container"
          />
        </div>
      </div>
      <div className="mt-1 pl-14">
        <button
          type="button"
          aria-expanded={editDetails}
          aria-controls={`service-details-${s.id}`}
          onClick={() => setEditDetails((open) => !open)}
          className="text-label-medium text-on-surface-variant hover:text-on-surface focus-visible:focus-ring inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 transition-colors"
        >
          <Icon icon="material-symbols:tune-rounded" size={18} aria-hidden="true" />
          {t('settings.editAliasAndGroup')}
          <Icon
            icon="material-symbols:expand-more-rounded"
            size={18}
            className={cn('transition-transform', editDetails && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
        {editDetails && (
          <div
            id={`service-details-${s.id}`}
            className="bg-surface-container-low mt-2 grid min-w-0 grid-cols-1 gap-3 rounded-2xl p-3 sm:grid-cols-2"
          >
            <TextField
              label={t('settings.alias')}
              value={alias}
              onChange={(event) => setAlias(event.target.value)}
              onBlur={() => {
                const nextAlias = alias.trim();
                if (nextAlias !== (s.alias?.trim() ?? '')) onAlias(s.id, nextAlias);
              }}
              placeholder={t('settings.aliasPlaceholder')}
            />
            <Select
              id={`settings-group-${s.id}`}
              label={t('settings.group')}
              options={selectOptions}
              value={s.group ?? ''}
              onChange={(value) => onGroup(s.id, value)}
              searchable
              searchPlaceholder={t('settings.searchGroups')}
            />
          </div>
        )}
      </div>
    </li>
  );
});

interface ServiceItemProps {
  s: Service;
  t: Translate;
  hideAddresses: boolean;
  selectOptions: { value: string; label: string }[];
  onOpen: (id: string) => void;
  onEdit: (id: string) => void;
  onAlias: (id: string, alias: string) => void;
  onGroup: (id: string, group: string) => void;
  onOrganize: (id: string, favorite: boolean) => void;
  onMonitoring: (id: string, paused: boolean) => void;
  onConfirmRemove: (id: string) => void;
}

type ServicesSectionProps = {
  services: Service[];
  allServices: Service[];
  groups: string[];
  preferences: Record<string, string | number | boolean>;
  t: Translate;
  searchQuery: string;
  onAdd: () => void;
  onOpen: (id: string) => void;
  onEdit: (id: string) => void;
  onAlias: (id: string, alias: string) => void;
  onGroup: (id: string, group: string) => void;
  onOrganize: (id: string, favorite: boolean) => void;
  onMonitoring: (id: string, paused: boolean) => void;
  onConfirmRemove: (id: string) => void;
};

const VirtualizedServiceList = memo(function VirtualizedServiceList({
  services,
  t,
  hideAddresses,
  selectOptions,
  onOpen,
  onEdit,
  onAlias,
  onGroup,
  onOrganize,
  onMonitoring,
  onConfirmRemove,
}: {
  services: Service[];
  t: Translate;
  hideAddresses: boolean;
  selectOptions: { value: string; label: string }[];
  onOpen: (id: string) => void;
  onEdit: (id: string) => void;
  onAlias: (id: string, alias: string) => void;
  onGroup: (id: string, group: string) => void;
  onOrganize: (id: string, favorite: boolean) => void;
  onMonitoring: (id: string, paused: boolean) => void;
  onConfirmRemove: (id: string) => void;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: services.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 92,
    overscan: 4,
  });

  if (services.length <= 8) {
    return (
      <ul
        className="border-outline-variant/70 bg-surface flex min-w-0 flex-col overflow-hidden rounded-2xl border"
        role="list"
        aria-label={t('settings.servicesList')}
      >
        {services.map((s) => (
          <ServiceItem
            key={s.id}
            s={s}
            t={t}
            hideAddresses={hideAddresses}
            selectOptions={selectOptions}
            onOpen={onOpen}
            onEdit={onEdit}
            onAlias={onAlias}
            onGroup={onGroup}
            onOrganize={onOrganize}
            onMonitoring={onMonitoring}
            onConfirmRemove={onConfirmRemove}
          />
        ))}
      </ul>
    );
  }

  return (
    <div
      ref={parentRef}
      className="border-outline-variant/70 bg-surface min-w-0 overflow-auto rounded-2xl border"
      style={{ maxHeight: '60vh', overflow: 'auto' }}
      role="list"
      aria-label={t('settings.servicesList')}
    >
      <div
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: '100%',
          position: 'relative',
        }}
      >
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const s = services[virtualItem.index];
          return (
            <div
              key={s.id}
              data-index={virtualItem.index}
              ref={virtualizer.measureElement}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translateY(${virtualItem.start}px)`,
              }}
            >
              <ServiceItem
                s={s}
                t={t}
                hideAddresses={hideAddresses}
                selectOptions={selectOptions}
                onOpen={onOpen}
                onEdit={onEdit}
                onAlias={onAlias}
                onGroup={onGroup}
                onOrganize={onOrganize}
                onMonitoring={onMonitoring}
                onConfirmRemove={onConfirmRemove}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
});

export const ServicesSection = memo(function ServicesSection({
  services,
  allServices,
  groups,
  preferences,
  t,
  searchQuery,
  onAdd,
  onOpen,
  onEdit,
  onAlias,
  onGroup,
  onOrganize,
  onMonitoring,
  onConfirmRemove,
}: ServicesSectionProps) {
  const hideAddresses = Boolean(preferences.hideAddresses);
  const isSearching = searchQuery.trim().length > 0;
  const hasServices = allServices.length > 0;

  const selectOptions = useMemo(
    () => [
      { value: '', label: t('settings.noGroup') },
      ...groups.map((g) => ({ value: g, label: g })),
    ],
    [groups, t]
  );

  const stats = useMemo(() => {
    const usedGroups = new Set<string>();
    let favoriteCount = 0;
    let pausedCount = 0;

    for (const service of allServices) {
      if (service.favorite) favoriteCount += 1;
      if (service.monitoringPaused || service.health === 'paused') pausedCount += 1;
      if (service.group) usedGroups.add(service.group.toLowerCase());
    }

    return {
      favoriteCount,
      pausedCount,
      groupCount: groups.filter((group) => usedGroups.has(group.toLowerCase())).length,
    };
  }, [allServices, groups]);

  if (!hasServices) {
    return (
      <Section
        id="settings-services"
        title={t('settings.services')}
        icon="material-symbols:dns-rounded"
        hideHeader
      >
        <div className="py-8 text-center">
          <div className="bg-primary-container text-on-primary-container mx-auto mb-4 grid size-16 place-items-center rounded-full">
            <Icon icon="material-symbols:dns-rounded" size={28} />
          </div>
          <h3 className="text-title-medium font-medium">{t('settings.noServices')}</h3>
          <p className="text-on-surface-variant mx-auto mt-2 max-w-xs text-sm">
            {t('settings.noServicesDesc')}
          </p>
          <AppButton
            icon="material-symbols:add-rounded"
            className="bg-primary text-on-primary mt-4 shadow-sm"
            onClick={onAdd}
          >
            {t('service.add')}
          </AppButton>
        </div>
      </Section>
    );
  }

  if (services.length === 0 && isSearching) {
    return (
      <Section
        id="settings-services"
        title={t('settings.services')}
        icon="material-symbols:dns-rounded"
        hideHeader
      >
        <div className="py-8 text-center">
          <div className="bg-surface-container-high mx-auto mb-4 grid size-16 place-items-center rounded-full">
            <Icon
              icon="material-symbols:search-off-rounded"
              size={28}
              className="text-on-surface-variant"
            />
          </div>
          <h3 className="text-title-medium font-medium">{t('settings.noResults')}</h3>
          <p className="text-on-surface-variant mt-2 text-sm">
            {t('settings.noResultsDesc', { query: searchQuery })}
          </p>
        </div>
      </Section>
    );
  }

  return (
    <Section
      id="settings-services"
      title={t('settings.services')}
      icon="material-symbols:dns-rounded"
      hideHeader
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-on-surface-variant flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span>
            {isSearching
              ? t('settings.filteredResults', { count: services.length, total: allServices.length })
              : t('settings.totalServices', { count: allServices.length })}
          </span>
          <span>{t('settings.favoriteCount', { count: stats.favoriteCount })}</span>
          <span>{t('settings.pausedCount', { count: stats.pausedCount })}</span>
          <span>{t('settings.groupCount', { count: stats.groupCount })}</span>
        </div>
        <AppButton
          icon="material-symbols:add-rounded"
          className="bg-primary text-on-primary shadow-sm"
          onClick={onAdd}
          size="small"
        >
          {t('service.add')}
        </AppButton>
      </div>

      <VirtualizedServiceList
        services={services}
        t={t}
        hideAddresses={hideAddresses}
        selectOptions={selectOptions}
        onOpen={onOpen}
        onEdit={onEdit}
        onAlias={onAlias}
        onGroup={onGroup}
        onOrganize={onOrganize}
        onMonitoring={onMonitoring}
        onConfirmRemove={onConfirmRemove}
      />
    </Section>
  );
});
