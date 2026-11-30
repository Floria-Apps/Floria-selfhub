import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';
import { disable, enable, isEnabled } from '@tauri-apps/plugin-autostart';
import { isPermissionGranted, requestPermission } from '@tauri-apps/plugin-notification';

import { getItem, setItem } from '../lib/storage';
import {
  getSystemLocale,
  isDesktop,
  LOCALES,
  loadSystemLocale,
  locale,
  t,
  type Locale,
} from '../lib/i18n';

const DEFAULT_SEED = '#6750a4';
export type ThemeMode = 'auto' | 'light' | 'dark';
export const THEME_MODES: ThemeMode[] = ['auto', 'light', 'dark'];
export type ThemeContrast = 'auto' | 'standard' | 'medium' | 'high';
export const THEME_CONTRASTS: ThemeContrast[] = ['auto', 'standard', 'medium', 'high'];
export const resolveThemeContrast = (contrast: ThemeContrast, prefersMore: boolean) =>
  contrast === 'auto' ? (prefersMore ? 'high' : 'standard') : contrast;
export const THEME_SEEDS = [
  { name: 'teal', color: '#008577' },
  { name: 'blue', color: '#3f6ad8' },
  { name: 'purple', color: '#6750a4' },
  { name: 'pink', color: '#c33f79' },
  { name: 'orange', color: '#d96a16' },
  { name: 'green', color: '#4c8b24' },
] as const;
/** Segundos entre atualizações automáticas (0 = só manual) */
export const REFRESH_OPTIONS = [0, 15, 30, 60, 300];
export type LocalePreference = 'auto' | Locale;

export interface Prefs {
  mode: ThemeMode;
  contrast: ThemeContrast;
  dynamicColor: boolean;
  monochromeServiceIcons: boolean;
  locale: LocalePreference;
  seedColor: string;
  refreshSeconds: number;
  historyRetention: string;
  hideAddresses: boolean;
  showTips: boolean;
  closeToTray: boolean;
  notificationsEnabled: boolean;
}

interface UiState extends Omit<Prefs, 'locale'> {
  languagePreference: LocalePreference;
  startOnLogin: boolean;
  systemDark: boolean;
  isDark: boolean;
  omniboxTick: number;
  modalOpen: boolean;
  editingId: string | null;
  toast: { text: string; kind: 'ok' | 'error' } | null;
  prefs: () => Prefs;
  applyPrefs: (raw: unknown) => void;
  load: () => Promise<void>;
  resetPrefs: () => void;
  setLanguagePreference: (preference: LocalePreference) => void;
  setNotificationsEnabled: (enabled: boolean) => Promise<void>;
  setStartOnLogin: (enabled: boolean) => Promise<void>;
  focusOmnibox: () => void;
  openModal: (serviceId?: string | null) => void;
  closeModal: () => void;
  showToast: (text: string, kind?: 'ok' | 'error') => void;
}

function systemDarkNow() {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
let persistenceInitialized = false;

export const useUi = create<UiState>((set, get) => {
  const initialSystemDark = systemDarkNow();

  if (typeof matchMedia !== 'undefined') {
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
      set((state) => ({
        systemDark: event.matches,
        isDark: state.mode === 'auto' ? event.matches : state.mode === 'dark',
      }));
    });
  }

  const applyPrefs = (raw: unknown) => {
    if (!raw || typeof raw !== 'object') return;
    const p = raw as Record<string, unknown>;
    const updates: Partial<UiState> = {};
    if (THEME_MODES.includes(p.mode as ThemeMode)) updates.mode = p.mode as ThemeMode;
    if (THEME_CONTRASTS.includes(p.contrast as ThemeContrast))
      updates.contrast = p.contrast as ThemeContrast;
    if (typeof p.dynamicColor === 'boolean') updates.dynamicColor = p.dynamicColor;
    if (typeof p.monochromeServiceIcons === 'boolean')
      updates.monochromeServiceIcons = p.monochromeServiceIcons;
    if (typeof p.seedColor === 'string') {
      const seedColor = p.seedColor.toLowerCase();
      if (THEME_SEEDS.some((seed) => seed.color === seedColor)) updates.seedColor = seedColor;
    }
    if (REFRESH_OPTIONS.includes(p.refreshSeconds as number))
      updates.refreshSeconds = p.refreshSeconds as number;
    if (typeof p.historyRetention === 'string') updates.historyRetention = p.historyRetention;
    if (typeof p.hideAddresses === 'boolean') updates.hideAddresses = p.hideAddresses;
    if (typeof p.showTips === 'boolean') updates.showTips = p.showTips;
    if (typeof p.closeToTray === 'boolean') updates.closeToTray = p.closeToTray;
    if (typeof p.notificationsEnabled === 'boolean')
      updates.notificationsEnabled = p.notificationsEnabled;
    set(updates);

    if (p.locale === 'auto') get().setLanguagePreference('auto');
    else if (typeof p.locale === 'string' && LOCALES.includes(p.locale)) {
      get().setLanguagePreference(p.locale);
    }
  };

  const state: UiState = {
    mode: 'auto',
    contrast: 'auto',
    dynamicColor: false,
    monochromeServiceIcons: false,
    languagePreference: 'auto',
    seedColor: DEFAULT_SEED,
    refreshSeconds: 30,
    historyRetention: '7d',
    hideAddresses: false,
    showTips: true,
    closeToTray: true,
    notificationsEnabled: false,
    startOnLogin: false,
    systemDark: initialSystemDark,
    isDark: initialSystemDark,
    omniboxTick: 0,
    modalOpen: false,
    editingId: null,
    toast: null,

    prefs: () => {
      const current = get();
      return {
        mode: current.mode,
        contrast: current.contrast,
        dynamicColor: current.dynamicColor,
        monochromeServiceIcons: current.monochromeServiceIcons,
        locale: current.languagePreference,
        seedColor: current.seedColor,
        refreshSeconds: current.refreshSeconds,
        historyRetention: current.historyRetention,
        hideAddresses: current.hideAddresses,
        showTips: current.showTips,
        closeToTray: current.closeToTray,
        notificationsEnabled: current.notificationsEnabled,
      };
    },

    applyPrefs,

    setLanguagePreference(preference) {
      if (preference !== 'auto' && !LOCALES.includes(preference)) return;
      locale.value = preference === 'auto' ? getSystemLocale() : preference;
      set({ languagePreference: preference });
    },

    async load() {
      locale.value = await loadSystemLocale();
      applyPrefs({
        mode: await getItem<unknown>('theme-mode', undefined),
        locale: await getItem<unknown>('locale', undefined),
      });
      applyPrefs(await getItem<unknown>('prefs', {}));

      if (!persistenceInitialized) {
        persistenceInitialized = true;
        let previous = get();
        useUi.subscribe((current) => {
          const previousPrefs = {
            mode: previous.mode,
            contrast: previous.contrast,
            dynamicColor: previous.dynamicColor,
            monochromeServiceIcons: previous.monochromeServiceIcons,
            locale: previous.languagePreference,
            seedColor: previous.seedColor,
            refreshSeconds: previous.refreshSeconds,
            historyRetention: previous.historyRetention,
            hideAddresses: previous.hideAddresses,
            showTips: previous.showTips,
            closeToTray: previous.closeToTray,
            notificationsEnabled: previous.notificationsEnabled,
          };
          const currentPrefs = {
            mode: current.mode,
            contrast: current.contrast,
            dynamicColor: current.dynamicColor,
            monochromeServiceIcons: current.monochromeServiceIcons,
            locale: current.languagePreference,
            seedColor: current.seedColor,
            refreshSeconds: current.refreshSeconds,
            historyRetention: current.historyRetention,
            hideAddresses: current.hideAddresses,
            showTips: current.showTips,
            closeToTray: current.closeToTray,
            notificationsEnabled: current.notificationsEnabled,
          };
          if (JSON.stringify(previousPrefs) !== JSON.stringify(currentPrefs)) {
            void setItem('prefs', currentPrefs);
          }
          if (previous.closeToTray !== current.closeToTray && isDesktop()) {
            const previousCloseToTray = previous.closeToTray;
            void invoke('set_close_to_tray', { enabled: current.closeToTray }).catch(() => {
              set({ closeToTray: previousCloseToTray });
              console.error('Falha ao alterar o comportamento ao fechar a janela');
              get().showToast(t('settings.systemIntegrationError'), 'error');
            });
          }
          previous = current;
        });
      }

      if (isDesktop()) {
        try {
          await invoke('set_close_to_tray', { enabled: get().closeToTray });
        } catch {
          console.error('Falha ao carregar a preferência de fechar para a bandeja');
          get().showToast(t('settings.systemIntegrationError'), 'error');
        }
      }
      if (isDesktop()) {
        try {
          set({ startOnLogin: await isEnabled() });
          if (get().notificationsEnabled && !(await isPermissionGranted())) {
            set({ notificationsEnabled: false });
            get().showToast(t('settings.notificationsPermissionDenied'), 'error');
          }
        } catch {
          console.error('Falha ao carregar as integrações do sistema');
          get().showToast(t('settings.systemIntegrationError'), 'error');
        }
      }
    },

    resetPrefs() {
      applyPrefs({
        mode: 'auto',
        contrast: 'auto',
        dynamicColor: false,
        monochromeServiceIcons: false,
        locale: 'auto',
        seedColor: DEFAULT_SEED,
        refreshSeconds: 30,
        historyRetention: '7d',
        hideAddresses: false,
        showTips: true,
        closeToTray: true,
      });
      set({ notificationsEnabled: false });
    },

    async setNotificationsEnabled(enabled) {
      if (!isDesktop()) return;
      if (enabled) {
        try {
          const granted =
            (await isPermissionGranted()) || (await requestPermission()) === 'granted';
          if (!granted) {
            get().showToast(t('settings.notificationsPermissionDenied'), 'error');
            return;
          }
        } catch {
          console.error('Falha ao solicitar permissão para notificações');
          get().showToast(t('settings.systemIntegrationError'), 'error');
          return;
        }
      }
      set({ notificationsEnabled: enabled });
    },

    async setStartOnLogin(enabled) {
      if (!isDesktop()) return;
      try {
        if (enabled) await enable();
        else await disable();
        set({ startOnLogin: enabled });
      } catch {
        console.error('Falha ao alterar a inicialização com o sistema');
        get().showToast(t('settings.systemIntegrationError'), 'error');
      }
    },

    focusOmnibox: () => set((current) => ({ omniboxTick: current.omniboxTick + 1 })),
    openModal: (serviceId = null) => set({ editingId: serviceId, modalOpen: true }),
    closeModal: () => set({ modalOpen: false }),
    showToast(text, kind = 'ok') {
      set({ toast: { text, kind } });
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => set({ toast: null }), 4000);
    },
  };

  return state;
});

useUi.subscribe((current, previous) => {
  if (current.mode !== previous.mode) {
    setModeFromStore(current.mode, current.systemDark);
  }
});

function setModeFromStore(mode: ThemeMode, systemDark: boolean) {
  const expectedIsDark = mode === 'auto' ? systemDark : mode === 'dark';
  if (useUi.getState().isDark !== expectedIsDark) {
    useUi.setState({ isDark: expectedIsDark });
  }
}
