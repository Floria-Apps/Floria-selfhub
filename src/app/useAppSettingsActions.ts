import { useCallback } from 'react';
import { buildConfig, copyText } from '@/lib/config';
import type { Translate } from '@/views/shared/types';
import { useServices } from '@/stores/services';
import { useUi, type ThemeContrast, type ThemeMode } from '@/stores/ui';
import { importConfiguration } from './importConfiguration';

type PreferenceValue = string | number | boolean;

const CONTRASTS = [
  'auto',
  'standard',
  'medium',
  'high',
] as const satisfies readonly ThemeContrast[];
const MODES = ['auto', 'light', 'dark'] as const satisfies readonly ThemeMode[];

function isOneOf<const Options extends readonly string[]>(
  value: unknown,
  options: Options
): value is Options[number] {
  return typeof value === 'string' && options.some((option) => option === value);
}

export function useAppSettingsActions(t: Translate) {
  const onPreference = useCallback((key: string, value: PreferenceValue) => {
    const ui = useUi.getState();
    switch (key) {
      case 'hideAddresses':
        if (typeof value === 'boolean') useUi.setState({ hideAddresses: value });
        break;
      case 'showTips':
        if (typeof value === 'boolean') useUi.setState({ showTips: value });
        break;
      case 'refreshSeconds':
        if (typeof value === 'number') useUi.setState({ refreshSeconds: value });
        break;
      case 'historyRetention':
        if (typeof value === 'string') useUi.setState({ historyRetention: value });
        break;
      case 'contrast':
        if (isOneOf(value, CONTRASTS)) useUi.setState({ contrast: value });
        break;
      case 'dynamicColor':
        if (typeof value === 'boolean') useUi.setState({ dynamicColor: value });
        break;
      case 'monochromeServiceIcons':
        if (typeof value === 'boolean') useUi.setState({ monochromeServiceIcons: value });
        break;
      case 'seedColor':
        if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value))
          useUi.setState({ seedColor: value.toLowerCase() });
        break;
      case 'mode':
        if (isOneOf(value, MODES)) useUi.setState({ mode: value });
        break;
      case 'languagePreference':
        if (typeof value === 'string') ui.setLanguagePreference(value);
        break;
      case 'closeToTray':
        if (typeof value === 'boolean') useUi.setState({ closeToTray: value });
        break;
      case 'notificationsEnabled':
        if (typeof value === 'boolean') void ui.setNotificationsEnabled(value);
        break;
      case 'startOnLogin':
        if (typeof value === 'boolean') void ui.setStartOnLogin(value);
        break;
    }
  }, []);

  const onExport = useCallback(async () => {
    const services = useServices.getState();
    const ui = useUi.getState();
    const copied = await copyText(buildConfig(services.list, ui.prefs(), services.groups));
    ui.showToast(
      t(copied ? 'settings.exportSuccess' : 'settings.exportFailed'),
      copied ? 'ok' : 'error'
    );
  }, [t]);

  const onImport = useCallback(
    async (text: string): Promise<boolean> => {
      const services = useServices.getState();
      const ui = useUi.getState();
      const result = await importConfiguration(text, {
        existingServices: services.list,
        addService: services.add,
        createGroup: services.createGroup,
        applyPreferences: ui.applyPrefs,
      });

      if (!result.ok) {
        if (result.reason === 'invalid') {
          ui.showToast(t('settings.importInvalid'), 'error');
        } else {
          console.error('Failed to import configuration', result.error);
          ui.showToast(
            t(
              result.added > 0 ? 'settings.importPartial' : 'settings.importFailed',
              result.added > 0 ? { count: result.added } : undefined
            ),
            'error'
          );
        }
        return false;
      }

      ui.showToast(t('settings.importSuccess', { count: result.added }));
      return true;
    },
    [t]
  );

  return { onPreference, onExport, onImport };
}
