import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Select, TextField } from '@/components/ui';
import { AppButton, AppIconButton, Avatar, Badge, StatusBadge } from '@/components/ui';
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

  useEffect(() => {
    setAlias(s.alias ?? '');
  }, [s.alias]);

  return (
    <li
      className={cn(
        'bg-surface-container-high shadow-elevation-1 min-w-0 rounded-3xl p-4',
        s.monitoringPaused && 'ring-secondary/30 ring-1'
      )}
      style={{ contain: 'layout style paint' }}
    >
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <div className="flex min-w-0 items-start gap-3">
          <Avatar src={s.logo} alt={displayName(s)} size="md" rounded={true} fallback={s.icon} />
          <button
            type="button"
            onClick={() => onOpen(s.id)}
            className="focus-visible:focus-ring hover:bg-surface-container min-w-0 flex-1 rounded-lg p-2 text-left"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="block max-w-full min-w-0 truncate font-medium">
                {displayName(s)}
              </span>
              <StatusBadge state={s.health} />
              {s.monitoringPaused && (
                <Badge variant="warning" icon="material-symbols:pause-circle-rounded" size="small">
                  {t('settings.monitoringPaused')}
                </Badge>
              )}
            </div>
            <small className="text-on-surface-variant mt-1 block truncate">
              {s.typeLabel}
              {hideAddresses ? '' : `, ${s.baseUrl}`}
            </small>
          </button>
        </div>
        <div
          className="flex shrink-0 items-center justify-end gap-1 sm:justify-self-end"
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
            label={t(s.favorite ? 'home.unfavorite' : 'home.favorite')}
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
      <div className="mt-3 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField
          label={t('settings.alias')}
          value={alias}
          onChange={(event) => setAlias(event.target.value)}
          onBlur={() => {
            const nextAlias = alias.trim();
            if (nextAlias !== (s.alias?.trim() ?? '')) onAlias(s.id, nextAlias);
          }}
          placeholder={t('settings.aliasPlaceholder')}
          helperText={t('settings.aliasHelper')}
        />
        <Select
          id={`settings-group-${s.id}`}
          label={t('settings.group')}
          options={selectOptions}
          value={s.group ?? ''}
          onChange={(value) => onGroup(s.id, value)}
          helperText={t('settings.groupHelper')}
          searchable
          searchPlaceholder={t('settings.searchGroups')}
        />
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
    estimateSize: () => 150,
    overscan: 4,
  });

  // If few items, render normally to keep simple layout/flow.
  if (services.length <= 8) {
    return (
      <ul
        className="bg-surface-container flex min-w-0 flex-col gap-3 rounded-2xl"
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
      className="bg-surface-container min-w-0 rounded-2xl"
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
                paddingBottom: '0.75rem',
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
      if (service.monitoringPaused) pausedCount += 1;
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
        <AppButton
          icon="material-symbols:add-rounded"
          className="bg-primary text-on-primary shadow-sm"
          onClick={onAdd}
        >
          {t('service.add')}
        </AppButton>
        <div className="text-on-surface-variant flex min-w-0 items-center gap-2 text-sm">
          <Icon icon="material-symbols:filter-list-rounded" size={16} />
          <span>
            {isSearching
              ? t('settings.filteredResults', { count: services.length, total: allServices.length })
              : t('settings.totalServices', { count: allServices.length })}
          </span>
        </div>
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

      {/* Quick stats */}
      <div className="text-on-surface-variant mt-4 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <div className="flex items-center gap-2">
          <Icon icon="material-symbols:favorite-rounded" size={16} className="text-primary" />
          <span>{t('settings.favoriteCount', { count: stats.favoriteCount })}</span>
        </div>
        <div className="flex items-center gap-2">
          <Icon icon="material-symbols:pause-circle-rounded" size={16} className="text-warning" />
          <span>{t('settings.pausedCount', { count: stats.pausedCount })}</span>
        </div>
        <div className="flex items-center gap-2">
          <Icon icon="material-symbols:folder-rounded" size={16} />
          <span>{t('settings.groupCount', { count: stats.groupCount })}</span>
        </div>
      </div>
    </Section>
  );
});
