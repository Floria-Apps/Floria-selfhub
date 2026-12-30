import { useState, useCallback, useMemo, useDeferredValue, memo } from 'react';
import {
  AppearanceSection,
  LanguageSection,
  PrivacySection,
  BehaviorSection,
  GroupsSection,
  ServicesSection,
  DataSection,
  AboutSection,
  ConfirmDialog,
} from './index';
import { type Service, type Translate, identityTranslate } from '@/views/shared/types';
import { DropdownMenu, AppIconButton, TextField, Kbd, KbdGroup, Dialog } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/m3e/cn';
import { SettingsPanel } from './SettingsPanel';

const nav = [
  { id: 'appearance', icon: 'material-symbols:palette-rounded' },
  { id: 'language', icon: 'material-symbols:language-rounded' },
  { id: 'privacy', icon: 'material-symbols:lock-rounded', key: 'privacy.title' },
  { id: 'behavior', icon: 'material-symbols:tune-rounded' },
  { id: 'groups', icon: 'material-symbols:folder-rounded' },
  { id: 'services', icon: 'material-symbols:dns-rounded' },
  { id: 'data', icon: 'material-symbols:database-rounded' },
  { id: 'about', icon: 'material-symbols:info-rounded' },
] as const;

const shortcuts = [
  { key: '⌘/, Ctrl+/', label: 'settings.shortcuts.search' },
  { key: '⌘N, Ctrl+N', label: 'settings.shortcuts.addService' },
  { key: 'Esc', label: 'settings.shortcuts.close' },
] as const;

// 1. SettingsHeader Component
const SettingsHeader = memo(function SettingsHeader({
  t,
  searchQuery,
  onSearchChange,
  hideAddresses,
  onToggleHideAddresses,
  onOpenShortcuts,
  onExport,
  onReset,
  onConfirmAllRemove,
  scrollTo,
}: {
  t: Translate;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  hideAddresses: boolean;
  onToggleHideAddresses: (v: boolean) => void;
  onOpenShortcuts: () => void;
  onExport?: () => void;
  onReset?: () => void;
  onConfirmAllRemove: () => void;
  scrollTo: (id: string) => void;
}) {
  return (
    <header className="bg-surface-container-low border-outline-variant/60 flex min-w-0 flex-col gap-4 rounded-3xl border p-4 sm:p-5">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="bg-primary-container text-on-primary-container grid size-11 shrink-0 place-items-center rounded-2xl">
            <Icon icon="material-symbols:palette-rounded" size={22} />
          </span>
          <h1 className="text-title-large sm:text-headline-medium min-w-0 font-semibold tracking-tight wrap-break-word">
            {t('settings.title')}
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <DropdownMenu
            id="settings-actions"
            menuLabel={t('settings.actions')}
            trigger={
              <AppIconButton
                icon="material-symbols:more-vert-rounded"
                label={t('settings.actions')}
              />
            }
          >
            {nav.map((n) => (
              <DropdownMenu.Item key={n.id} icon={n.icon} onClick={() => scrollTo(n.id)}>
                {t('key' in n && n.key ? n.key : `settings.${n.id}`)}
              </DropdownMenu.Item>
            ))}
            <DropdownMenu.Separator />
            <DropdownMenu.CheckboxItem
              checked={hideAddresses}
              onCheckedChange={onToggleHideAddresses}
            >
              {t('privacy.hide')}
            </DropdownMenu.CheckboxItem>
            <DropdownMenu.Separator />
            <DropdownMenu.Item icon="material-symbols:keyboard-rounded" onClick={onOpenShortcuts}>
              {t('settings.shortcuts')}
            </DropdownMenu.Item>
            <DropdownMenu.Item icon="material-symbols:content-copy-rounded" onClick={onExport}>
              {t('settings.exportBtn')}
            </DropdownMenu.Item>
            <DropdownMenu.Item icon="material-symbols:restart-alt-rounded" onClick={onReset}>
              {t('settings.resetPrefsBtn')}
            </DropdownMenu.Item>
            <DropdownMenu.Item
              icon="material-symbols:delete-forever-rounded"
              danger
              onClick={onConfirmAllRemove}
            >
              {t('settings.removeAll')}
            </DropdownMenu.Item>
          </DropdownMenu>
        </div>
      </div>
      <div className="min-w-0">
        <TextField
          label={t('settings.search')}
          placeholder={t('settings.searchPlaceholder')}
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          type="search"
          leadingIcon={
            <Icon
              icon="material-symbols:search-rounded"
              size={20}
              className="text-on-surface-variant"
            />
          }
        />
      </div>
    </header>
  );
});

// 2. SettingsNavigation Component
const SettingsNavigation = memo(function SettingsNavigation({
  t,
  activeSection,
  onSelectSection,
}: {
  t: Translate;
  activeSection: string;
  onSelectSection: (id: string) => void;
}) {
  return (
    <div className="bg-surface-container/90 shadow-elevation-1 min-w-0 rounded-2xl px-2 py-1 backdrop-blur-md lg:sticky lg:top-2 lg:z-20 lg:self-start">
      <nav
        aria-label={t('settings.quickNav')}
        className="flex min-w-0 scrollbar-none flex-nowrap gap-2 overflow-x-auto overscroll-x-contain py-1 lg:flex-col lg:overflow-visible [&::-webkit-scrollbar]:hidden"
      >
        {nav.map((n) => {
          const labelKey = 'key' in n && n.key ? n.key : `settings.${n.id}`;
          const isActive = activeSection === n.id;
          return (
            <button
              key={n.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'group text-label-large focus-visible:focus-ring flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-3 py-2 font-medium transition-colors lg:w-full lg:justify-start lg:rounded-xl',
                isActive
                  ? 'bg-secondary-container text-on-secondary-container border-transparent'
                  : 'border-outline-variant text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
              )}
              onClick={() => onSelectSection(n.id)}
            >
              <Icon
                icon={n.icon}
                size={18}
                className={cn(
                  'shrink-0 transition-colors',
                  isActive
                    ? 'text-on-secondary-container'
                    : 'text-on-surface-variant group-hover:text-on-surface'
                )}
              />
              <span className="whitespace-nowrap">{t(labelKey)}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
});

// 3. SettingsSections Component
const SettingsSections = memo(function SettingsSections({
  services,
  filteredServices,
  groups,
  preferences,
  t,
  searchQuery,
  activeSections,
  onAdd,
  onOpen,
  onEdit,
  onAlias,
  onGroup,
  onOrganize,
  onMonitoring,
  onCreateGroup,
  onRemoveGroup,
  onExport,
  onReset,
  onImport,
  onPreference,
  setConfirm,
}: {
  services: Service[];
  filteredServices: Service[];
  groups: string[];
  preferences: Record<string, string | number | boolean>;
  t: Translate;
  searchQuery: string;
  activeSections: string[];
  onAdd?: () => void;
  onOpen?: (id: string) => void;
  onEdit?: (id: string) => void;
  onAlias?: (id: string, alias: string) => void;
  onGroup?: (id: string, group: string) => void;
  onOrganize?: (id: string, favorite: boolean) => void;
  onMonitoring?: (id: string, paused: boolean) => void;
  onCreateGroup?: (group: string) => void;
  onRemoveGroup?: (group: string) => void;
  onExport?: () => void;
  onReset?: () => void;
  onImport?: (text: string) => Promise<boolean>;
  onPreference?: (key: string, value: string | number | boolean) => void;
  setConfirm: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      {nav
        .filter((n) => activeSections.includes(n.id))
        .map((n) => (
          <SettingsPanel
            key={n.id}
            id={n.id}
            title={t('key' in n && n.key ? n.key : `settings.${n.id}`)}
            icon={n.icon}
          >
            {(() => {
              switch (n.id) {
                case 'appearance':
                  return (
                    <AppearanceSection
                      preferences={preferences}
                      t={t}
                      onPreference={onPreference!}
                    />
                  );
                case 'language':
                  return (
                    <LanguageSection preferences={preferences} t={t} onPreference={onPreference!} />
                  );
                case 'privacy':
                  return (
                    <PrivacySection preferences={preferences} t={t} onPreference={onPreference!} />
                  );
                case 'behavior':
                  return (
                    <BehaviorSection preferences={preferences} t={t} onPreference={onPreference!} />
                  );
                case 'groups':
                  return (
                    <GroupsSection
                      groups={groups}
                      t={t}
                      onCreateGroup={onCreateGroup!}
                      onRemoveGroup={onRemoveGroup!}
                      searchQuery={searchQuery}
                    />
                  );
                case 'services':
                  return (
                    <ServicesSection
                      services={filteredServices}
                      allServices={services}
                      groups={groups}
                      preferences={preferences}
                      t={t}
                      searchQuery={searchQuery}
                      onAdd={onAdd!}
                      onOpen={onOpen!}
                      onEdit={onEdit!}
                      onAlias={onAlias!}
                      onGroup={onGroup!}
                      onOrganize={onOrganize!}
                      onMonitoring={onMonitoring!}
                      onConfirmRemove={setConfirm}
                    />
                  );
                case 'data':
                  return (
                    <DataSection
                      t={t}
                      onExport={onExport!}
                      onReset={onReset!}
                      onImport={onImport!}
                      onConfirmRemoveAll={() => setConfirm('all')}
                    />
                  );
                case 'about':
                  return <AboutSection t={t} />;
                default:
                  return null;
              }
            })()}
          </SettingsPanel>
        ))}
    </div>
  );
});

// 4. SettingsDialogs Component
const SettingsDialogs = memo(function SettingsDialogs({
  confirm,
  services,
  t,
  onCancelConfirm,
  onConfirmAction,
  showShortcuts,
  onCloseShortcuts,
}: {
  confirm: string | null;
  services: Service[];
  t: Translate;
  onCancelConfirm: () => void;
  onConfirmAction: (id: string) => void;
  showShortcuts: boolean;
  onCloseShortcuts: (open: boolean) => void;
}) {
  return (
    <>
      <ConfirmDialog
        confirm={confirm}
        services={services}
        t={t}
        onCancel={onCancelConfirm}
        onConfirm={onConfirmAction}
      />
      <Dialog
        open={showShortcuts}
        onOpenChange={onCloseShortcuts}
        title={t('settings.shortcuts')}
        maxWidth="sm"
      >
        <dl className="space-y-3">
          {shortcuts.map((s) => (
            <div
              key={s.key}
              className="bg-surface-container-high flex min-w-0 flex-wrap items-start gap-3 rounded-xl p-3 sm:flex-nowrap sm:items-center"
            >
              <KbdGroup>
                {s.key.split(', ').map((k, i) => (
                  <Kbd key={i}>{k}</Kbd>
                ))}
              </KbdGroup>
              <dd className="text-body-medium text-on-surface min-w-0 flex-1 wrap-break-word">
                {t(s.label)}
              </dd>
            </div>
          ))}
        </dl>
      </Dialog>
    </>
  );
});

type SettingsViewProps = {
  services: Service[];
  groups?: string[];
  preferences?: Record<string, string | number | boolean>;
  t?: Translate;
  onAdd?: () => void;
  onOpen?: (id: string) => void;
  onEdit?: (id: string) => void;
  onRemove?: (id: string) => void;
  onRemoveAll?: () => void;
  onPreference?: (key: string, value: string | number | boolean) => void;
  onAlias?: (id: string, alias: string) => void;
  onGroup?: (id: string, group: string) => void;
  onOrganize?: (id: string, favorite: boolean) => void;
  onMonitoring?: (id: string, paused: boolean) => void;
  onCreateGroup?: (group: string) => void;
  onRemoveGroup?: (group: string) => void;
  onImport?: (text: string) => Promise<boolean>;
  onExport?: () => void;
  onReset?: () => void;
};

export default function SettingsView({
  services = [],
  groups = [],
  preferences = {},
  t = identityTranslate,
  onAdd,
  onOpen,
  onEdit,
  onRemove,
  onRemoveAll,
  onPreference,
  onAlias,
  onGroup,
  onOrganize,
  onMonitoring,
  onCreateGroup,
  onRemoveGroup,
  onImport,
  onExport,
  onReset,
}: SettingsViewProps) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState('appearance');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const activeSections = useMemo(
    () => (deferredSearchQuery.trim() ? ['groups', 'services'] : [activeSection]),
    [activeSection, deferredSearchQuery]
  );

  const hideAddresses = Boolean(preferences.hideAddresses);

  const selectSection = useCallback((id: string) => {
    setActiveSection(id);
    setSearchQuery('');
  }, []);

  const scrollTo = useCallback(
    (id: string) => {
      selectSection(id);
      document.getElementById('settings-sections')?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start',
      });
    },
    [selectSection]
  );

  const handleSearchChange = useCallback((query: string) => {
    setSearchQuery(query);
    if (query.trim()) setActiveSection('services');
  }, []);

  const handleToggleHideAddresses = useCallback(
    (v: boolean) => {
      onPreference?.('hideAddresses', v);
    },
    [onPreference]
  );

  const handleOpenShortcuts = useCallback(() => {
    setShowShortcuts(true);
  }, []);

  const handleConfirmAllRemove = useCallback(() => {
    setConfirm('all');
  }, []);

  const handleCancelConfirm = useCallback(() => {
    setConfirm(null);
  }, []);

  const handleConfirmAction = useCallback(
    (id: string) => {
      if (id === 'all') onRemoveAll?.();
      else onRemove?.(id);
      setConfirm(null);
    },
    [onRemoveAll, onRemove]
  );

  const filteredServices = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    const base = !q
      ? services
      : services.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.alias?.toLowerCase().includes(q) ||
            s.typeLabel.toLowerCase().includes(q) ||
            s.group?.toLowerCase().includes(q)
        );
    // Keep monitored services first, then organize by group and display name.
    return [...base].sort((a, b) => {
      const aPaused = a.monitoringPaused || a.health === 'paused';
      const bPaused = b.monitoringPaused || b.health === 'paused';
      if (aPaused !== bPaused) return aPaused ? 1 : -1;

      const ga = a.group?.trim().toLowerCase() ?? '';
      const gb = b.group?.trim().toLowerCase() ?? '';
      if (ga !== gb) {
        if (ga === '') return 1;
        if (gb === '') return -1;
        return ga.localeCompare(gb);
      }
      return (a.alias || a.name).localeCompare(b.alias || b.name);
    });
  }, [services, deferredSearchQuery]);

  return (
    <main className="bg-surface mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-5 pb-6">
      <SettingsHeader
        t={t}
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        hideAddresses={hideAddresses}
        onToggleHideAddresses={handleToggleHideAddresses}
        onOpenShortcuts={handleOpenShortcuts}
        onExport={onExport}
        onReset={onReset}
        onConfirmAllRemove={handleConfirmAllRemove}
        scrollTo={scrollTo}
      />
      <div
        id="settings-sections"
        className="grid min-w-0 scroll-mt-4 gap-4 lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-start lg:gap-6"
      >
        <SettingsNavigation t={t} activeSection={activeSection} onSelectSection={selectSection} />
        <SettingsSections
          services={services}
          filteredServices={filteredServices}
          groups={groups}
          preferences={preferences}
          t={t}
          searchQuery={searchQuery}
          activeSections={activeSections}
          onAdd={onAdd}
          onOpen={onOpen}
          onEdit={onEdit}
          onAlias={onAlias}
          onGroup={onGroup}
          onOrganize={onOrganize}
          onMonitoring={onMonitoring}
          onCreateGroup={onCreateGroup}
          onRemoveGroup={onRemoveGroup}
          onExport={onExport}
          onReset={onReset}
          onImport={onImport}
          onPreference={onPreference}
          setConfirm={setConfirm}
        />
      </div>
      <SettingsDialogs
        confirm={confirm}
        services={services}
        t={t}
        onCancelConfirm={handleCancelConfirm}
        onConfirmAction={handleConfirmAction}
        showShortcuts={showShortcuts}
        onCloseShortcuts={setShowShortcuts}
      />
    </main>
  );
}
