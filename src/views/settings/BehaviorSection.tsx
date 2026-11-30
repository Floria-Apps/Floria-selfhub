import { Segmented, SettingRow } from '@/components/ui';
import { Section, toggle, type Translate } from '@/views/shared/types';

type BehaviorSectionProps = {
  preferences: Record<string, string | number | boolean>;
  t: Translate;
  onPreference: (key: string, value: string | number | boolean) => void;
};

const refreshOptions = [
  { value: 0, label: 'opt.off' },
  { value: 15, label: '15s' },
  { value: 30, label: '30s' },
  { value: 60, label: '1m' },
  { value: 300, label: '5m' },
];

const historyRetentionOptions = [
  { value: '24h', label: '24h' },
  { value: '7d', label: '7d' },
  { value: '1m', label: '1m' },
  { value: '6m', label: '6m' },
  { value: '1y', label: '1y' },
];

export function BehaviorSection({ preferences, t, onPreference }: BehaviorSectionProps) {
  const prefNum = (key: string, fallback: number) => Number(preferences[key] ?? fallback);

  return (
    <Section
      id="settings-behavior"
      title={t('settings.behavior')}
      icon="material-symbols:tune-rounded"
      hideHeader
    >
      <SettingRow
        key="refreshSeconds"
        title={t('settings.refresh')}
        description={t('settings.refreshDesc')}
        divider
      >
        <Segmented
          label={t('settings.refresh')}
          modelValue={prefNum('refreshSeconds', 30)}
          onChange={(value) => onPreference('refreshSeconds', value)}
          options={refreshOptions.map((o) => ({
            value: o.value,
            label: typeof o.label === 'string' && o.label.startsWith('opt.') ? t(o.label) : o.label,
          }))}
        />
      </SettingRow>
      <SettingRow
        key="historyRetention"
        title={t('settings.historyRetention')}
        description={t('settings.historyRetentionDesc')}
        divider
      >
        <Segmented
          label={t('settings.historyRetention')}
          modelValue={String(preferences.historyRetention ?? '7d')}
          onChange={(value) => onPreference('historyRetention', value)}
          options={historyRetentionOptions.map((o) => ({ value: o.value, label: o.label }))}
        />
      </SettingRow>
      {toggle({
        key: 'showTips',
        label: 'settings.showTips',
        description: 'settings.showTipsDesc',
        preferences,
        t,
        onPreference,
      })}
      {toggle({
        key: 'notificationsEnabled',
        label: 'settings.notifications',
        description: 'settings.notificationsDesc',
        divider: true,
        preferences,
        t,
        onPreference,
      })}
      {toggle({
        key: 'closeToTray',
        label: 'settings.tray',
        description: 'settings.trayDesc',
        divider: true,
        preferences,
        t,
        onPreference,
      })}
      {toggle({
        key: 'startOnLogin',
        label: 'settings.startOnLogin',
        description: 'settings.startOnLoginDesc',
        preferences,
        t,
        onPreference,
      })}
    </Section>
  );
}
