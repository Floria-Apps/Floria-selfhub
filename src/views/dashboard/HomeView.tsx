import { lazy, memo, Suspense, useCallback, useMemo, useState } from 'react';
import type { AvailabilityPoint } from '@/lib/history';
import {
  AppButton,
  AppCallout,
  Badge,
  Dialog,
  FilterChips,
  Skeleton,
  TextField,
} from '@/components/ui';
import type { Service, Translate } from '@/views/shared/types';
import { identityTranslate } from '@/views/shared/types';

import { ServiceCard } from './ServiceCard';
import { AttentionSection } from './AttentionSection';
import { EmptyState } from './EmptyState';

type Filter = 'all' | 'attention' | 'ok' | 'warn' | 'bad' | 'loading' | 'paused';

interface HomeViewProps {
  services: Service[];
  groups?: string[];
  ready?: boolean;
  hideAddresses?: boolean;
  showTips?: boolean;
  t?: Translate;
  onAdd?: () => void;
  onOpen?: (id: string) => void;
  onRefresh?: (id: string) => void;
  onFavorite?: (service: Service) => void;
  onMove?: (id: string, offset: -1 | 1) => void;
  onOrganize?: (id: string, group: string, favorite: boolean) => void;
  onAlias?: (id: string, alias: string) => void;
  onMonitoring?: (id: string, paused: boolean) => void;
  availability?: AvailabilityPoint[];
}

const FILTER_OPTIONS: Filter[] = ['all', 'attention', 'ok', 'warn', 'bad', 'loading', 'paused'];
const EMPTY_GROUPS: string[] = [];
const AvailabilityChart = lazy(() => import('@/views/dashboard/AvailabilityChart'));

function HomeView({
  services,
  groups = EMPTY_GROUPS,
  ready = true,
  hideAddresses,
  showTips,
  t = identityTranslate,
  onAdd,
  onOpen,
  onRefresh,
  onFavorite,
  onMove,
  onOrganize,
  onAlias,
  onMonitoring,
  availability = [],
}: HomeViewProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const [aliasTarget, setAliasTarget] = useState<Service | null>(null);
  const [aliasDraft, setAliasDraft] = useState('');
  const openAliasEditor = useCallback((service: Service) => {
    setAliasDraft(service.alias ?? '');
    setAliasTarget(service);
  }, []);
  const closeAliasEditor = useCallback(() => setAliasTarget(null), []);
  const saveAlias = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!aliasTarget) return;
      onAlias?.(aliasTarget.id, aliasDraft);
      setAliasTarget(null);
    },
    [aliasDraft, aliasTarget, onAlias]
  );

  const filtered = useMemo(
    () =>
      services.filter(
        (service) =>
          filter === 'all' ||
          (filter === 'attention'
            ? !service.monitoringPaused && (service.health === 'bad' || service.health === 'warn')
            : filter === 'paused'
              ? service.monitoringPaused
              : !service.monitoringPaused && service.health === filter)
      ),
    [services, filter]
  );

  const attention = useMemo(
    () =>
      filtered
        .filter((s) => !s.monitoringPaused && (s.health === 'bad' || s.health === 'warn'))
        .sort((a, b) => Number(b.health === 'bad') - Number(a.health === 'bad')),
    [filtered]
  );

  const counts = useMemo(() => {
    const result = new Map<Filter, number>(FILTER_OPTIONS.map((key) => [key, 0]));
    result.set('all', services.length);
    for (const service of services) {
      if (service.monitoringPaused) {
        result.set('paused', (result.get('paused') ?? 0) + 1);
      } else if (service.health !== 'paused') {
        result.set(service.health, (result.get(service.health) ?? 0) + 1);
        if (service.health === 'bad' || service.health === 'warn') {
          result.set('attention', (result.get('attention') ?? 0) + 1);
        }
      }
    }
    return result;
  }, [services]);

  const sections = useMemo(() => {
    type Section = {
      id: string;
      label: string;
      group: string;
      favorite: boolean;
      services: Service[];
    };
    const buckets = new Map<string, Service[]>();
    const normalizedGroups = new Map<string, string>();
    for (const group of groups) {
      const normalized = group.trim().toLowerCase();
      if (!buckets.has(normalized)) buckets.set(normalized, []);
      normalizedGroups.set(normalized, group);
    }
    const favorites: Service[] = [];
    const ungrouped: Service[] = [];

    for (const service of filtered) {
      if (service.favorite) {
        favorites.push(service);
        continue;
      }
      const groupName = service.group?.trim() ?? '';
      if (!groupName) {
        ungrouped.push(service);
      } else {
        const normalized = groupName.toLowerCase();
        if (!buckets.has(normalized)) {
          buckets.set(normalized, []);
          normalizedGroups.set(normalized, groupName);
        }
        buckets.get(normalized)?.push(service);
      }
    }

    const result: Section[] = [];
    if (favorites.length) {
      result.push({
        id: 'favorites',
        label: t('home.favorites'),
        group: '',
        favorite: true,
        services: favorites,
      });
    }
    for (const [normalized, groupServices] of buckets) {
      const group = normalizedGroups.get(normalized) ?? '';
      if (groupServices.length || showTips) {
        result.push({
          id: `group:${group}`,
          label: group,
          group,
          favorite: false,
          services: groupServices,
        });
      }
    }
    if (ungrouped.length || showTips) {
      result.push({
        id: 'group:',
        label: t('home.group.other'),
        group: '',
        favorite: false,
        services: ungrouped,
      });
    }
    return result;
  }, [filtered, groups, showTips, t]);

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLElement>) => {
      event.preventDefault();
      const id = event.dataTransfer.getData('text/plain');
      if (!id) return;
      const group = event.currentTarget.dataset.group ?? '';
      const favorite = event.currentTarget.dataset.favorite === 'true';
      const source = services.find((service) => service.id === id);
      if (
        source &&
        source.group?.trim().toLowerCase() === group.toLowerCase() &&
        !!source.favorite === favorite
      )
        return;
      onOrganize?.(id, group, favorite);
    },
    [services, onOrganize]
  );

  const filterChipsOptions = useMemo(
    () =>
      FILTER_OPTIONS.map((key) => ({
        value: key,
        count: counts.get(key) ?? 0,
        label: t(
          key === 'all'
            ? 'home.all'
            : key === 'attention'
              ? 'home.attentionTitle'
              : key === 'paused'
                ? 'settings.monitoringPaused'
                : `state.${key}`
        ),
      })),
    [counts, t]
  );

  if (!services.length && ready) {
    return <EmptyState t={t} showTips={showTips} onAdd={onAdd} />;
  }

  if (!services.length) {
    return (
      <main className="mx-auto max-w-5xl" aria-busy="true" aria-label={t('home.title')}>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-4">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-24 rounded-3xl" />
          ))}
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-headline-medium font-semibold tracking-tight">{t('home.title')}</h1>
        <AppButton
          icon="material-symbols:add-rounded"
          onClick={onAdd}
          size="medium"
          variant="filled"
        >
          {t('service.add')}
        </AppButton>
      </header>

      <FilterChips
        ariaLabel={t('home.healthSummary')}
        className="scrollbar-none flex-nowrap overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden"
        modelValue={filter}
        onChange={(value) => setFilter(typeof value === 'string' ? (value as Filter) : 'all')}
        options={filterChipsOptions}
      />

      {filter !== 'all' && (
        <p className="text-on-surface-variant mt-2 text-sm" aria-live="polite">
          {t('home.activeFilter', {
            status: t(
              filter === 'attention'
                ? 'home.attentionTitle'
                : filter === 'paused'
                  ? 'settings.monitoringPaused'
                  : `state.${filter}`
            ),
          })}
          <AppButton
            variant="text"
            size="small"
            onClick={() => setFilter('all')}
            className="text-primary ml-2 underline"
          >
            {t('home.clearFilter')}
          </AppButton>
        </p>
      )}

      {showTips && (
        <AppCallout variant="secondary" icon="material-symbols:drag-indicator" className="mt-4">
          {t('home.dragHint')}
        </AppCallout>
      )}

      {availability.length > 0 && (
        <Suspense fallback={null}>
          <AvailabilityChart points={availability} t={t} />
        </Suspense>
      )}

      {filter === 'attention' && attention.length > 0 ? (
        <AttentionSection attention={attention} t={t} onOpen={onOpen} onRefresh={onRefresh} />
      ) : null}

      {filter !== 'attention' &&
        sections.map((section) => (
          <section
            key={section.id}
            className="mt-8"
            data-group={section.group}
            data-favorite={section.favorite}
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDrop}
          >
            <header className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-title-large font-semibold">{section.label}</h2>
              <Badge variant="secondary" size="small">
                {section.services.length}
              </Badge>
            </header>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-4">
              {section.services.length === 0 && showTips && (
                <p className="border-outline-variant text-on-surface-variant bg-surface-container/50 col-span-full rounded-3xl border-2 border-dashed p-6 text-center text-sm">
                  {t('home.groupDrop')}
                </p>
              )}
              {section.services.map((service, index) => (
                <ServiceCard
                  key={service.id}
                  service={service}
                  groups={groups}
                  index={index}
                  sectionServicesLength={section.services.length}
                  hideAddresses={hideAddresses}
                  t={t}
                  onOpen={onOpen}
                  onFavorite={onFavorite}
                  onMove={onMove}
                  onAlias={openAliasEditor}
                  onMonitoring={onMonitoring}
                  onOrganize={onOrganize}
                />
              ))}
            </div>
          </section>
        ))}

      {filter !== 'all' && filtered.length === 0 && (
        <AppCallout variant="surface" icon="material-symbols:filter-alt-rounded" className="mt-8">
          {t('home.noFilterMatches')}
        </AppCallout>
      )}

      <Dialog
        open={aliasTarget !== null}
        onOpenChange={(open) => {
          if (!open) closeAliasEditor();
        }}
        title={t('modal.alias')}
        description={t('modal.aliasHint')}
        maxWidth="sm"
      >
        <form onSubmit={saveAlias} className="space-y-5">
          <TextField
            id="home-service-alias"
            label={t('modal.alias')}
            value={aliasDraft}
            onChange={(event) => setAliasDraft(event.target.value)}
            placeholder={t('modal.aliasPlaceholder')}
            autoComplete="off"
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <AppButton variant="text" onClick={closeAliasEditor}>
              {t('modal.cancel')}
            </AppButton>
            <AppButton type="submit" variant="filled">
              {t('modal.save')}
            </AppButton>
          </div>
        </form>
      </Dialog>
    </main>
  );
}

function areHomeViewPropsEqual(previous: HomeViewProps, next: HomeViewProps): boolean {
  const sameServices =
    previous.services === next.services ||
    (previous.services.length === next.services.length &&
      previous.services.every((service, index) => {
        const nextService = next.services[index];
        return (
          !!nextService &&
          service.id === nextService.id &&
          service.name === nextService.name &&
          service.alias === nextService.alias &&
          service.typeLabel === nextService.typeLabel &&
          service.logo === nextService.logo &&
          service.baseUrl === nextService.baseUrl &&
          service.group === nextService.group &&
          service.favorite === nextService.favorite &&
          service.monitoringPaused === nextService.monitoringPaused &&
          service.health === nextService.health &&
          service.error === nextService.error
        );
      }));

  return (
    sameServices &&
    previous.groups === next.groups &&
    previous.ready === next.ready &&
    previous.hideAddresses === next.hideAddresses &&
    previous.showTips === next.showTips &&
    previous.t === next.t &&
    previous.onAdd === next.onAdd &&
    previous.onOpen === next.onOpen &&
    previous.onRefresh === next.onRefresh &&
    previous.onFavorite === next.onFavorite &&
    previous.onMove === next.onMove &&
    previous.onOrganize === next.onOrganize &&
    previous.onAlias === next.onAlias &&
    previous.onMonitoring === next.onMonitoring &&
    previous.availability === next.availability
  );
}

export default memo(HomeView, areHomeViewPropsEqual);
