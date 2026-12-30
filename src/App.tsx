import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useColorMode } from '@/components/ui/providers/color-mode-provider';
import { useM3Theme } from '@/components/ui/providers/m3-theme-provider';
import { useAppLifecycle } from '@/app/useAppLifecycle';

import { META } from '@/services/registry';
import { serviceDisplayName } from '@/lib/service';
import { t, locale } from '@/lib/i18n';
import { useServices } from '@/stores/services';
import { useSnapshots } from '@/stores/snapshots';
import { useTabs } from '@/stores/tabs';
import { resolveThemeContrast, useUi } from '@/stores/ui';
import { isServerMode } from '@/lib/transport';
import { useAuth } from '@/stores/auth';
import LoginScreen from '@/views/LoginScreen';
import { useAppSettingsActions } from '@/app/useAppSettingsActions';
import { useAppServiceData } from '@/app/useAppServiceData';
import type { Service } from '@/views/shared/types';

const HomeView = lazy(() => import('@/views/dashboard/HomeView'));
const ServiceView = lazy(() => import('@/views/service/ServiceView'));
const SettingsView = lazy(() => import('@/views/settings/SettingsView'));
const ServiceModal = lazy(() => import('@/components/service/ServiceModal'));
const RightPanel = lazy(() => import('@/components/service/RightPanel'));
import type { ServiceConfig } from '@/services/types';

import Toolbar from '@/components/layout/Toolbar';
import TabSidebar from '@/components/layout/TabSidebar';

import { ErrorBoundary, Skeleton, Snackbar } from '@/components/ui';

/**
 * Inner app shell — only mounted when authenticated (or in non-server modes).
 * Keeps useAppLifecycle and all the existing logic.
 */
function AppShell() {
  const ui = useUi(
    useShallow((state) => ({
      mode: state.mode,
      contrast: state.contrast,
      dynamicColor: state.dynamicColor,
      seedColor: state.seedColor,
      languagePreference: state.languagePreference,
      startOnLogin: state.startOnLogin,
      hideAddresses: state.hideAddresses,
      showTips: state.showTips,
      refreshSeconds: state.refreshSeconds,
      omniboxTick: state.omniboxTick,
      modalOpen: state.modalOpen,
      editingId: state.editingId,
      prefs: state.prefs,
      openModal: state.openModal,
      closeModal: state.closeModal,
      showToast: state.showToast,
      resetPrefs: state.resetPrefs,
    }))
  );
  const services = useServices(
    useShallow((state) => ({
      list: state.list,
      groups: state.groups,
      ready: state.ready,
      get: state.get,
      add: state.add,
      update: state.update,
      updateAlias: state.updateAlias,
      updateOrganization: state.updateOrganization,
      setMonitoringPaused: state.setMonitoringPaused,
      setAlertsEnabled: state.setAlertsEnabled,
      moveWithinGroup: state.moveWithinGroup,
      moveBefore: state.moveBefore,
      organize: state.organize,
      createGroup: state.createGroup,
      removeGroup: state.removeGroup,
      remove: state.remove,
    }))
  );
  const tabs = useTabs(
    useShallow((state) => ({
      tabs: state.tabs,
      activeId: state.activeId,
      activeService: state.activeService,
      isSettings: state.isSettings,
      panelOpen: state.panelOpen,
      canBack: state.canBack,
      canForward: state.canForward,
      activate: state.activate,
      back: state.back,
      forward: state.forward,
      moveBefore: state.moveBefore,
      openNewTab: state.openNewTab,
      openService: state.openService,
      openSettings: state.openSettings,
      close: state.close,
      closeForService: state.closeForService,
      togglePanel: state.togglePanel,
    }))
  );
  const snapshots = useSnapshots(
    useShallow((state) => ({
      history: state.history,
      lastStates: state.lastStates,
      historyOf: state.historyOf,
      refresh: state.refresh,
      loadActions: state.loadActions,
    }))
  );
  const activeService = tabs.activeService;
  const { list, focused, availability } = useAppServiceData({
    services: services.list,
    history: snapshots.history,
    lastStates: snapshots.lastStates,
    activeService: activeService ?? undefined,
  });
  const { setMode } = useColorMode();
  const { updateTheme } = useM3Theme();
  const [prefersMoreContrast, setPrefersMoreContrast] = useState(
    () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-contrast: more)').matches
  );
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const closeMobileNavigation = useCallback(() => setMobileNavigationOpen(false), []);

  useAppLifecycle();

  useEffect(() => {
    if (typeof matchMedia === 'undefined') return undefined;
    const query = matchMedia('(prefers-contrast: more)');
    const sync = () => setPrefersMoreContrast(query.matches);
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    setMode(ui.mode === 'auto' ? 'system' : ui.mode);
  }, [setMode, ui.mode]);

  useEffect(() => {
    const activeService = tabs.activeService;
    updateTheme({
      source: {
        primary: ui.dynamicColor && activeService ? META[activeService.type].color : ui.seedColor,
      },
      variant: 'tonalSpot',
      contrast: resolveThemeContrast(ui.contrast, prefersMoreContrast),
      motion: 'expressive',
    });
  }, [
    tabs.activeService,
    ui.contrast,
    ui.dynamicColor,
    ui.seedColor,
    prefersMoreContrast,
    updateTheme,
  ]);

  useEffect(() => {
    document.documentElement.lang = locale.value;
  }, [ui.languagePreference]);

  const tTranslate = useCallback(
    (key: string, params?: Record<string, string | number>) => t(key, params),
    []
  );
  const settingsActions = useAppSettingsActions(tTranslate);
  const openAdd = useCallback(() => useUi.getState().openModal(null), []);
  const openService = useCallback((id: string) => useTabs.getState().openService(id), []);
  const refreshService = useCallback((id: string) => {
    void useSnapshots.getState().refresh(id);
  }, []);
  const toggleFavorite = useCallback((service: Service) => {
    const store = useServices.getState();
    const current = store.get(service.id);
    if (current) {
      store.updateOrganization(service.id, {
        favorite: !current.favorite,
        group: current.group,
      });
    }
  }, []);
  const moveService = useCallback((id: string, offset: -1 | 1) => {
    useServices.getState().moveWithinGroup(id, offset);
  }, []);
  const organizeService = useCallback((id: string, group: string, favorite: boolean) => {
    useServices.getState().organize(id, null, { favorite, group: group || undefined });
  }, []);
  const updateAlias = useCallback((id: string, alias: string) => {
    useServices.getState().updateAlias(id, alias);
  }, []);
  const setMonitoring = useCallback(
    (id: string, paused: boolean) => {
      void useServices
        .getState()
        .setMonitoringPaused(id, paused)
        .catch(() => ui.showToast(t('settings.monitoringUpdateFailed'), 'error'));
    },
    [ui]
  );
  const setAlertsEnabled = useCallback(
    (id: string, enabled: boolean) => {
      void useServices
        .getState()
        .setAlertsEnabled(id, enabled)
        .catch(() => ui.showToast(t('notification.preferenceUpdateFailed'), 'error'));
    },
    [ui]
  );

  async function saveService(draft: Omit<ServiceConfig, 'id'>, existing?: ServiceConfig) {
    if (existing) {
      await services.update(existing.id, draft);
      void snapshots.loadActions(existing.id);
      void snapshots.refresh(existing.id);
      ui.showToast(t('modal.saved'));
    } else {
      const created = await services.add(draft);
      tabs.openService(created.id);
      void snapshots.refresh(created.id);
      ui.showToast(t('modal.added', { name: serviceDisplayName(created) }));
    }
    ui.closeModal();
  }

  return (
    <>
      <div className="bg-surface-container-lowest text-on-surface flex h-full min-h-0 flex-col gap-2 p-2">
        {!isOnline && (
          <div className="bg-warn-container text-on-warn-container rounded-2xl px-4 py-2 text-sm">
            {t('common.offline')}
          </div>
        )}
        <Toolbar
          services={list}
          current={focused}
          pageTitle={
            focused
              ? focused.alias?.trim() || focused.name
              : tabs.isSettings
                ? t('settings.title')
                : t('tab.home')
          }
          hideAddresses={ui.hideAddresses}
          focusTick={ui.omniboxTick}
          canBack={tabs.canBack}
          canForward={tabs.canForward}
          navigationOpen={mobileNavigationOpen}
          panelOpen={tabs.panelOpen}
          t={tTranslate}
          onBack={() => tabs.back()}
          onForward={() => tabs.forward()}
          onToggleNavigation={() => setMobileNavigationOpen((open) => !open)}
          onOpenService={(id) => tabs.openService(id)}
          onAdd={openAdd}
          onNewTab={() => tabs.openNewTab()}
          onSettings={() => tabs.openSettings()}
          onTogglePanel={() => tabs.togglePanel()}
        />
        <div className="flex min-h-0 min-w-0 flex-1 gap-2">
          <TabSidebar
            tabs={tabs.tabs}
            services={list}
            groups={services.groups}
            activeId={tabs.activeId}
            mobileOpen={mobileNavigationOpen}
            settings={tabs.isSettings}
            t={tTranslate}
            onActivate={(id) => {
              tabs.activate(id);
              closeMobileNavigation();
            }}
            onRemoveTab={(id) => {
              tabs.close(id);
              closeMobileNavigation();
            }}
            onNewTab={() => {
              tabs.openNewTab();
              closeMobileNavigation();
            }}
            onSettings={() => {
              tabs.openSettings();
              closeMobileNavigation();
            }}
            onClose={closeMobileNavigation}
            onMoveService={(id, offset) => services.moveWithinGroup(id, offset)}
            onMoveServiceBefore={(id, targetId) => services.moveBefore(id, targetId)}
            onMoveTabBefore={(id, targetId) => tabs.moveBefore(id, targetId)}
            onOrganize={(id, group) => {
              const service = services.get(id);
              if (service)
                services.organize(id, null, {
                  favorite: service.favorite ?? false,
                  group: group || undefined,
                });
            }}
          />
          <section
            className="bg-surface border-outline-variant/30 min-h-0 min-w-0 flex-1 overflow-y-auto rounded-2xl border p-4 sm:p-5 lg:p-6"
            role="tabpanel"
            tabIndex={0}
          >
            <ErrorBoundary>
              <Suspense fallback={<Skeleton className="mx-auto min-h-40 max-w-5xl rounded-3xl" />}>
                {focused ? (
                  <ServiceView
                    service={focused}
                    hideAddresses={ui.hideAddresses}
                    showTips={ui.showTips}
                    panelOpen={tabs.panelOpen}
                    t={tTranslate}
                    onEdit={(id) => ui.openModal(id)}
                  />
                ) : tabs.isSettings ? (
                  <SettingsView
                    services={list}
                    groups={services.groups}
                    preferences={{
                      ...ui.prefs(),
                      languagePreference: ui.languagePreference,
                      startOnLogin: ui.startOnLogin,
                    }}
                    t={tTranslate}
                    onAdd={openAdd}
                    onOpen={(id) => tabs.openService(id)}
                    onEdit={(id) => ui.openModal(id)}
                    onRemove={(id) => {
                      tabs.closeForService(id);
                      const name = services.get(id) ? serviceDisplayName(services.get(id)!) : '';
                      services.remove(id);
                      ui.showToast(t('panel.removed', { name }));
                    }}
                    onRemoveAll={() => {
                      for (const service of [...services.list]) {
                        tabs.closeForService(service.id);
                        services.remove(service.id);
                      }
                      ui.showToast(t('settings.resetDone'));
                    }}
                    onPreference={settingsActions.onPreference}
                    onAlias={(id, alias) => services.updateAlias(id, alias)}
                    onGroup={(id, group) =>
                      services.updateOrganization(id, {
                        favorite: !!services.get(id)?.favorite,
                        group,
                      })
                    }
                    onOrganize={(id, favorite) =>
                      services.updateOrganization(id, {
                        favorite,
                        group: services.get(id)?.group,
                      })
                    }
                    onMonitoring={(id, paused) => services.setMonitoringPaused(id, paused)}
                    onCreateGroup={(name) => services.createGroup(name)}
                    onRemoveGroup={(name) => services.removeGroup(name)}
                    onExport={settingsActions.onExport}
                    onImport={settingsActions.onImport}
                    onReset={() => ui.resetPrefs()}
                  />
                ) : (
                  <HomeView
                    services={list}
                    groups={services.groups}
                    ready={services.ready}
                    hideAddresses={ui.hideAddresses}
                    showTips={ui.showTips}
                    refreshSeconds={ui.refreshSeconds}
                    availability={availability}
                    t={tTranslate}
                    onAdd={openAdd}
                    onOpen={openService}
                    onRefresh={refreshService}
                    onFavorite={toggleFavorite}
                    onMove={moveService}
                    onOrganize={organizeService}
                    onAlias={updateAlias}
                    onMonitoring={setMonitoring}
                    onAlertsToggle={setAlertsEnabled}
                  />
                )}
              </Suspense>
            </ErrorBoundary>
          </section>
          {tabs.panelOpen && activeService && focused && (
            <div
              className="bg-scrim/40 fixed inset-0 z-40 flex justify-end p-3 lg:static lg:z-auto lg:block lg:bg-transparent lg:p-0"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) tabs.togglePanel();
              }}
            >
              <div className="h-full w-full max-w-sm lg:w-72 lg:max-w-none xl:w-80">
                <Suspense fallback={<Skeleton className="h-full w-full rounded-[28px]" />}>
                  <RightPanel
                    service={focused}
                    t={tTranslate}
                    onClose={() => tabs.togglePanel()}
                    onEdit={() => ui.openModal(activeService.id)}
                    onRemove={() => {
                      const name = serviceDisplayName(activeService);
                      tabs.closeForService(activeService.id);
                      services.remove(activeService.id);
                      ui.showToast(t('panel.removed', { name }));
                    }}
                  />
                </Suspense>
              </div>
            </div>
          )}
        </div>
      </div>
      <AppSnackbar />
      <Suspense fallback={null}>
        <ServiceModal
          open={ui.modalOpen}
          service={ui.editingId ? services.get(ui.editingId) : undefined}
          hideAddresses={ui.hideAddresses}
          t={tTranslate}
          onClose={() => ui.closeModal()}
          onSave={saveService}
        />
      </Suspense>
    </>
  );
}

function AppSnackbar() {
  const toast = useUi((state) => state.toast);
  return <Snackbar toast={toast} onClose={() => useUi.setState({ toast: null })} />;
}

export default function App() {
  const { status, check } = useAuth();

  // Run auth check on mount
  useEffect(() => {
    void check();
  }, [check]);

  // In server mode, show login screen until authenticated
  if (isServerMode() && status !== 'authenticated') {
    return <LoginScreen />;
  }

  return <AppShell />;
}
