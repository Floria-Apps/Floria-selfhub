import { Icon, Segmented, SettingRow } from '@/components/ui';
import { cn } from '@/lib/m3e/cn';
import { THEME_SEEDS } from '@/stores/ui';
import { Section, toggle, type Translate } from '@/views/shared/types';

type AppearanceSectionProps = {
  preferences: Record<string, string | number | boolean>;
  t: Translate;
  onPreference: (key: string, value: string | number | boolean) => void;
};

const modeOptions = [
  { value: 'auto', label: 'opt.auto', icon: 'material-symbols:auto-mode-rounded' },
  { value: 'light', label: 'opt.light', icon: 'material-symbols:light-mode-rounded' },
  { value: 'dark', label: 'opt.dark', icon: 'material-symbols:dark-mode-rounded' },
];

const contrastOptions = [
  { value: 'auto', label: 'opt.auto' },
  { value: 'standard', label: 'opt.standard' },
  { value: 'medium', label: 'opt.medium' },
  { value: 'high', label: 'opt.high' },
];

export function AppearanceSection({ preferences, t, onPreference }: AppearanceSectionProps) {
  const prefStr = (key: string, fallback: string) => String(preferences[key] ?? fallback);
  const seedColor = prefStr('seedColor', '#6750a4').toLowerCase();

  return (
    <Section
      id="settings-appearance"
      title={t('settings.appearance')}
      icon="material-symbols:palette-rounded"
      hideHeader
    >
      <SettingRow
        key="mode"
        title={t('settings.theme')}
        description={t('settings.themeDesc')}
        divider
      >
        <Segmented
          label={t('settings.theme')}
          modelValue={prefStr('mode', 'auto')}
          onChange={(value) => onPreference('mode', value)}
          options={modeOptions.map((o) => ({ value: o.value, label: t(o.label), icon: o.icon }))}
        />
      </SettingRow>
      <SettingRow
        key="contrast"
        title={t('settings.contrast')}
        description={t('settings.contrastDesc')}
        divider
      >
        <Segmented
          label={t('settings.contrast')}
          modelValue={prefStr('contrast', 'auto')}
          onChange={(value) => onPreference('contrast', value)}
          options={contrastOptions.map((option) => ({
            value: option.value,
            label: t(option.label),
          }))}
        />
      </SettingRow>
      <SettingRow
        key="seedColor"
        title={t('settings.accent')}
        description={t('settings.accentDesc')}
        divider
      >
        <div role="group" aria-label={t('settings.accent')} className="flex flex-wrap gap-2">
          {THEME_SEEDS.map((seed) => {
            const selected = seedColor === seed.color;
            const colorName = t(`settings.seed.${seed.name}`);
            return (
              <button
                key={seed.name}
                type="button"
                aria-pressed={selected}
                aria-label={t('settings.seedColor', { color: colorName })}
                title={colorName}
                onClick={() => onPreference('seedColor', seed.color)}
                className={cn(
                  'focus-visible:focus-ring flex size-10 items-center justify-center rounded-full border-2 transition-shadow',
                  selected
                    ? 'border-on-surface ring-secondary ring-offset-surface ring-2 ring-offset-2'
                    : 'border-outline-variant hover:ring-outline-variant hover:ring-2'
                )}
                style={{ backgroundColor: seed.color }}
              >
                {selected && (
                  <Icon icon="material-symbols:check-rounded" size={18} className="text-white" />
                )}
              </button>
            );
          })}
        </div>
      </SettingRow>
      {toggle({
        key: 'dynamicColor',
        label: 'settings.dynamic',
        description: 'settings.dynamicDesc',
        preferences,
        t,
        onPreference,
      })}
      {toggle({
        key: 'monochromeServiceIcons',
        label: 'settings.monochromeServiceIcons',
        description: 'settings.monochromeServiceIconsDesc',
        preferences,
        t,
        onPreference,
      })}
    </Section>
  );
}
