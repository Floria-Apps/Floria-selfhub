import { Section, toggle, type Translate } from '@/views/shared/types';

type PrivacySectionProps = {
  preferences: Record<string, string | number | boolean>;
  t: Translate;
  onPreference: (key: string, value: string | number | boolean) => void;
};

export function PrivacySection({ preferences, t, onPreference }: PrivacySectionProps) {
  return (
    <Section
      id="settings-privacy"
      title={t('privacy.title')}
      icon="material-symbols:lock-rounded"
      hideHeader
    >
      {toggle({
        key: 'hideAddresses',
        label: 'privacy.hide',
        description: 'privacy.hideDesc',
        preferences,
        t,
        onPreference,
      })}
    </Section>
  );
}
