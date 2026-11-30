import { Segmented, SettingRow } from '@/components/ui';
import { Section, type Translate } from '@/views/shared/types';

type LanguageSectionProps = {
  preferences: Record<string, string | number | boolean>;
  t: Translate;
  onPreference: (key: string, value: string | number | boolean) => void;
};

const languageOptions = [
  { value: 'auto', label: 'opt.auto', icon: 'material-symbols:language-rounded' },
  { value: 'en', label: 'English' },
  { value: 'pt-BR', label: 'Português' },
];

export function LanguageSection({ preferences, t, onPreference }: LanguageSectionProps) {
  const prefStr = (key: string, fallback: string) => String(preferences[key] ?? fallback);

  return (
    <Section
      id="settings-language"
      title={t('settings.language')}
      icon="material-symbols:language-rounded"
      hideHeader
    >
      <SettingRow key="languagePreference" title={t('settings.language')} divider>
        <Segmented
          label={t('settings.language')}
          modelValue={prefStr('languagePreference', 'auto')}
          onChange={(value) => onPreference('languagePreference', value)}
          options={languageOptions.map((o) => ({
            value: o.value,
            label: typeof o.label === 'string' && o.label.startsWith('opt.') ? t(o.label) : o.label,
            icon: o.icon,
          }))}
        />
      </SettingRow>
    </Section>
  );
}
