import { beforeEach, describe, expect, it, vi } from 'vitest';
import { locale } from '../../lib/i18n';
import { resolveThemeContrast, useUi } from '../ui';

vi.mock('@tauri-apps/plugin-autostart', () => ({
  disable: vi.fn(),
  enable: vi.fn(),
  isEnabled: vi.fn(async () => false),
}));

vi.mock('@tauri-apps/plugin-notification', () => ({
  isPermissionGranted: vi.fn(async () => true),
  requestPermission: vi.fn(async () => 'granted'),
}));

vi.mock('../../lib/storage', () => ({
  getItem: vi.fn(async (_key: string, fallback: unknown) => fallback),
  setItem: vi.fn(async () => undefined),
}));

describe('UI language preference', () => {
  const originalLocale = locale.value;

  beforeEach(() => {
    useUi.setState({
      mode: 'auto',
      contrast: 'auto',
      dynamicColor: false,
      languagePreference: 'auto',
      seedColor: '#6750a4',
      refreshSeconds: 30,
      hideAddresses: false,
      showTips: true,
      closeToTray: true,
      notificationsEnabled: false,
      startOnLogin: false,
      systemDark: false,
      isDark: false,
      omniboxTick: 0,
      modalOpen: false,
      editingId: null,
      toast: null,
    });
    locale.value = originalLocale;
  });

  it('switches between automatic and explicitly selected languages', () => {
    const ui = useUi.getState();
    ui.setLanguagePreference('pt-BR');

    expect(useUi.getState().languagePreference).toBe('pt-BR');
    expect(locale.value).toBe('pt-BR');
    expect(ui.prefs().locale).toBe('pt-BR');

    ui.setLanguagePreference('auto');
    expect(useUi.getState().languagePreference).toBe('auto');
    expect(ui.prefs().locale).toBe('auto');
  });

  it('restores automatic language from preferences', () => {
    const ui = useUi.getState();
    ui.setLanguagePreference('pt-BR');
    ui.applyPrefs({ locale: 'auto' });

    expect(useUi.getState().languagePreference).toBe('auto');
    expect(ui.prefs().locale).toBe('auto');
  });

  it('persists the close-to-tray preference and restores its default when reset', () => {
    const ui = useUi.getState();

    expect(useUi.getState().closeToTray).toBe(true);
    ui.applyPrefs({ closeToTray: false });
    expect(useUi.getState().closeToTray).toBe(false);
    expect(ui.prefs().closeToTray).toBe(false);

    ui.resetPrefs();
    expect(useUi.getState().closeToTray).toBe(true);
  });

  it('persists the tips preference and restores its default when reset', () => {
    const ui = useUi.getState();

    expect(useUi.getState().showTips).toBe(true);
    ui.applyPrefs({ showTips: false });
    expect(useUi.getState().showTips).toBe(false);
    expect(ui.prefs().showTips).toBe(false);

    ui.resetPrefs();
    expect(useUi.getState().showTips).toBe(true);
  });

  it('applies automatic contrast and service color preferences', () => {
    const ui = useUi.getState();

    expect(ui.contrast).toBe('auto');
    expect(ui.dynamicColor).toBe(false);
    ui.applyPrefs({ contrast: 'high', dynamicColor: true });
    expect(useUi.getState().contrast).toBe('high');
    expect(useUi.getState().dynamicColor).toBe(true);
    expect(ui.prefs()).toMatchObject({ contrast: 'high', dynamicColor: true });

    ui.applyPrefs({ contrast: 'invalid', dynamicColor: 'yes' });
    expect(useUi.getState().contrast).toBe('high');
    expect(useUi.getState().dynamicColor).toBe(true);

    ui.resetPrefs();
    expect(useUi.getState().contrast).toBe('auto');
    expect(useUi.getState().dynamicColor).toBe(false);
  });

  it('resolves automatic contrast from the system accessibility preference', () => {
    expect(resolveThemeContrast('auto', false)).toBe('standard');
    expect(resolveThemeContrast('auto', true)).toBe('high');
    expect(resolveThemeContrast('medium', true)).toBe('medium');
  });

  it('applies valid theme colors and resets to the standard color', () => {
    const ui = useUi.getState();

    expect(useUi.getState().seedColor).toBe('#6750a4');
    ui.applyPrefs({ seedColor: '#008577' });
    expect(useUi.getState().seedColor).toBe('#008577');
    expect(ui.prefs().seedColor).toBe('#008577');

    ui.applyPrefs({ seedColor: 'not-a-color' });
    ui.applyPrefs({ seedColor: '#abcdef' });
    expect(useUi.getState().seedColor).toBe('#008577');

    ui.resetPrefs();
    expect(useUi.getState().seedColor).toBe('#6750a4');
  });
});
