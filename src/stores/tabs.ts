import { create } from 'zustand';
import { getItem, setItem } from '../lib/storage';
import { useServices } from './services';

export interface Tab {
  id: string;
  /** null = página inicial (nova aba) */
  serviceId: string | null;
  panelOpen: boolean;
  panelSize: number;
}

/** Marcador usado no lugar do id de um serviço para a aba de configurações */
export const SETTINGS_ID = '__settings__';

const DEFAULT_PANEL_SIZE = 58;
const MIN_PANEL_SIZE = 35;
const MAX_PANEL_SIZE = 63;

interface StoredTab {
  serviceId: string | null;
  panelOpen?: boolean;
  panelSize?: number;
}

interface TabsState {
  tabs: Tab[];
  activeId: string;
  active: Tab | undefined;
  activeService: ReturnType<ReturnType<typeof useServices.getState>['get']>;
  isSettings: boolean;
  panelOpen: boolean;
  panelSize: number;
  canBack: boolean;
  canForward: boolean;
  activate: (id: string) => void;
  back: () => void;
  forward: () => void;
  moveUp: (id: string) => void;
  moveDown: (id: string) => void;
  moveBefore: (id: string, targetId: string) => void;
  openNewTab: () => void;
  openService: (serviceId: string) => void;
  openSettings: () => void;
  close: (id: string) => void;
  closeForService: (serviceId: string) => void;
  togglePanel: () => void;
  setPanelSize: (value: number) => void;
  restore: () => Promise<void>;
}

const newId = () => crypto.randomUUID();

function createTab(
  serviceId: string | null,
  panelOpen = false,
  panelSize = DEFAULT_PANEL_SIZE
): Tab {
  return { id: newId(), serviceId, panelOpen, panelSize };
}

const derive = (tabs: Tab[], activeId: string, nav: string[], navIndex: number) => {
  const active = tabs.find((tab) => tab.id === activeId);
  const service = useServices.getState().get(active?.serviceId);
  return {
    active,
    activeService: service,
    isSettings: active?.serviceId === SETTINGS_ID,
    panelOpen: active?.panelOpen ?? false,
    panelSize: active?.panelSize ?? DEFAULT_PANEL_SIZE,
    canBack: navIndex > 0,
    canForward: navIndex < nav.length - 1,
  };
};

export const useTabs = create<TabsState>((set, get) => {
  let nav = [''];
  let navIndex = 0;
  const initialTab = createTab(null);
  nav = [initialTab.id];

  const commit = (tabs: Tab[], activeId: string, nextNav = nav, nextNavIndex = navIndex) => {
    nav = nextNav;
    navIndex = nextNavIndex;
    set({ tabs, activeId, ...derive(tabs, activeId, nav, navIndex) });
    void setItem('tabs', {
      tabs: tabs.map(({ serviceId, panelOpen, panelSize }) => ({
        serviceId,
        panelOpen,
        panelSize,
      })),
      serviceIds: tabs.map((tab) => tab.serviceId),
      active: Math.max(
        0,
        tabs.findIndex((tab) => tab.id === activeId)
      ),
    });
  };

  const activate = (id: string) => {
    const { tabs, activeId } = get();
    if (id === activeId) return;
    const nextNav = [...nav.slice(0, navIndex + 1), id];
    commit(tabs, id, nextNav, nextNav.length - 1);
  };

  const openNewTab = () => {
    const tabs = [...get().tabs, createTab(null)];
    commit(tabs, get().activeId);
    activate(tabs[tabs.length - 1].id);
  };

  return {
    tabs: [initialTab],
    activeId: initialTab.id,
    ...derive([initialTab], initialTab.id, nav, navIndex),

    activate,

    back() {
      if (navIndex <= 0) return;
      const nextIndex = navIndex - 1;
      commit(get().tabs, nav[nextIndex], nav, nextIndex);
    },

    forward() {
      if (navIndex >= nav.length - 1) return;
      const nextIndex = navIndex + 1;
      commit(get().tabs, nav[nextIndex], nav, nextIndex);
    },

    moveUp(id) {
      const tabs = [...get().tabs];
      const index = tabs.findIndex((tab) => tab.id === id);
      if (index <= 0) return;
      const [tab] = tabs.splice(index, 1);
      if (tab) tabs.splice(index - 1, 0, tab);
      commit(tabs, get().activeId);
    },

    moveDown(id) {
      const tabs = [...get().tabs];
      const index = tabs.findIndex((tab) => tab.id === id);
      if (index < 0 || index >= tabs.length - 1) return;
      const [tab] = tabs.splice(index, 1);
      if (tab) tabs.splice(index + 1, 0, tab);
      commit(tabs, get().activeId);
    },

    moveBefore(id, targetId) {
      if (id === targetId) return;
      const tabs = [...get().tabs];
      const index = tabs.findIndex((tab) => tab.id === id);
      if (index < 0 || !tabs.some((tab) => tab.id === targetId)) return;
      const [tab] = tabs.splice(index, 1);
      if (!tab) return;
      tabs.splice(
        tabs.findIndex((item) => item.id === targetId),
        0,
        tab
      );
      commit(tabs, get().activeId);
    },

    openNewTab,

    openService(serviceId) {
      const { tabs, activeId } = get();
      const existing = tabs.find((tab) => tab.serviceId === serviceId);
      if (existing) return activate(existing.id);
      const active = tabs.find((tab) => tab.id === activeId);
      if (active?.serviceId === null) {
        commit(
          tabs.map((tab) => (tab.id === activeId ? { ...tab, serviceId } : tab)),
          activeId
        );
        return;
      }
      const nextTabs = [...tabs, createTab(serviceId)];
      commit(nextTabs, activeId);
      activate(nextTabs[nextTabs.length - 1].id);
    },

    openSettings() {
      const { tabs, activeId } = get();
      const existing = tabs.find((tab) => tab.serviceId === SETTINGS_ID);
      if (existing) return activate(existing.id);
      const active = tabs.find((tab) => tab.id === activeId);
      if (active?.serviceId === null) {
        commit(
          tabs.map((tab) => (tab.id === activeId ? { ...tab, serviceId: SETTINGS_ID } : tab)),
          activeId
        );
        return;
      }
      const nextTabs = [...tabs, createTab(SETTINGS_ID)];
      commit(nextTabs, activeId);
      activate(nextTabs[nextTabs.length - 1].id);
    },

    close(id) {
      const { tabs, activeId } = get();
      const index = tabs.findIndex((tab) => tab.id === id);
      if (index < 0) return;
      const isClosingActive = activeId === id;
      const nextTabs = tabs.filter((tab) => tab.id !== id);
      const nextNav = nav.filter((entry) => entry !== id);
      if (nextTabs.length === 0) {
        const newTab = createTab(null);
        commit([newTab], newTab.id, [newTab.id], 0);
        return;
      }
      if (isClosingActive) {
        const nextActiveId = nextTabs[Math.max(0, index - 1)].id;
        const nextIndex = Math.min(navIndex, nextNav.length - 1);
        commit(nextTabs, activeId, nextNav, nextIndex);
        activate(nextActiveId);
      } else {
        const nextIndex = Math.min(navIndex, nextNav.length - 1);
        commit(nextTabs, activeId, nextNav, nextIndex);
      }
    },

    closeForService(serviceId) {
      get()
        .tabs.filter((tab) => tab.serviceId === serviceId)
        .forEach((tab) => get().close(tab.id));
    },

    togglePanel() {
      const { active, activeService, tabs, activeId } = get();
      if (!active || !activeService) return;
      commit(
        tabs.map((tab) => (tab.id === activeId ? { ...tab, panelOpen: !tab.panelOpen } : tab)),
        activeId
      );
    },

    setPanelSize(value) {
      if (!get().active || !Number.isFinite(value)) return;
      const size = Math.min(MAX_PANEL_SIZE, Math.max(MIN_PANEL_SIZE, value));
      const { tabs, activeId } = get();
      commit(
        tabs.map((tab) => (tab.id === activeId ? { ...tab, panelSize: size } : tab)),
        activeId
      );
    },

    async restore() {
      const saved = await getItem<{
        tabs?: StoredTab[];
        serviceIds?: (string | null)[];
        active?: number;
      } | null>('tabs', null);

      if (!saved) return;
      const savedTabs: StoredTab[] = saved.tabs?.length
        ? saved.tabs
        : (saved.serviceIds ?? []).map((serviceId) => ({ serviceId }));
      const services = useServices.getState();
      const valid = savedTabs.filter(
        ({ serviceId }) =>
          serviceId === null || serviceId === SETTINGS_ID || services.get(serviceId)
      );
      if (!valid.length) return;

      const tabs = valid.map(({ serviceId, panelOpen, panelSize }) =>
        createTab(
          serviceId,
          panelOpen === true,
          typeof panelSize === 'number' && Number.isFinite(panelSize)
            ? Math.min(MAX_PANEL_SIZE, Math.max(MIN_PANEL_SIZE, panelSize))
            : DEFAULT_PANEL_SIZE
        )
      );
      const savedActive =
        typeof saved.active === 'number' && Number.isInteger(saved.active) ? saved.active : 0;
      const activeId = tabs[Math.min(Math.max(savedActive, 0), tabs.length - 1)].id;
      commit(tabs, activeId, [activeId], 0);
    },
  };
});

useServices.subscribe(() => {
  const { active } = useTabs.getState();
  useTabs.setState({ activeService: useServices.getState().get(active?.serviceId) });
});
