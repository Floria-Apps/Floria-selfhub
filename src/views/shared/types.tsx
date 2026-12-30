import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { AppButton, StatusDot, type ButtonVariant } from '@/components/ui';
import { SettingRow, Switch } from '@/components/ui';

/** Service health states */
export type Health = 'ok' | 'warn' | 'bad' | 'loading' | 'paused';
/** Simple stat display */
export type Stat = { label: string; value: string };
/** Service configuration with runtime state */
export type Service = {
  id: string;
  name: string;
  alias?: string;
  type: string;
  typeLabel: string;
  icon: string;
  logo?: string;
  color: string;
  baseUrl: string;
  group?: string;
  favorite?: boolean;
  monitoringPaused?: boolean;
  alertsEnabled?: boolean;
  health: Health;
  error?: string;
  updatedAt?: string;
  lastCheckedAt?: number;
  lastSuccessAt?: number;
  responseTimeMs?: number;
  stale?: boolean;
  stats?: Stat[];
  actions?: { id: string; label: string; icon?: string }[];
};
export type Translate = (key: string, params?: Record<string, string | number>) => string;
// eslint-disable-next-line react-refresh/only-export-components
export const identityTranslate: Translate = (key) => key;

// eslint-disable-next-line react-refresh/only-export-components
export function displayName(service: Service) {
  return service.alias?.trim() || service.name;
}

/** Small action button using AppButton with sensible defaults */
export function ActionButton({
  children,
  onClick,
  disabled,
  icon,
  className = '',
  title,
  variant = 'text',
}: {
  children?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  icon?: string;
  className?: string;
  title?: string;
  variant?: ButtonVariant;
}) {
  return (
    <AppButton
      type="button"
      variant={variant}
      icon={icon}
      title={title}
      aria-label={!children ? title : undefined}
      disabled={disabled}
      onClick={onClick}
      className={className}
    >
      {children}
    </AppButton>
  );
}

/** Service status badge with health dot and URL */
export function ServiceBadge({
  service,
  hideAddresses,
  t = identityTranslate,
}: {
  service: Service;
  hideAddresses?: boolean;
  t?: Translate;
}) {
  const statusLabel = service.monitoringPaused
    ? t('settings.monitoringPaused')
    : t(`state.${service.health}`);
  return (
    <div className="bg-surface/70 min-w-0 rounded-2xl px-3 py-2.5 text-sm">
      <div className="flex items-center gap-2">
        {service.monitoringPaused ? (
          <Icon icon="material-symbols:pause-circle-rounded" size={18} />
        ) : (
          <StatusDot state={service.health} decorative />
        )}
        {statusLabel}
      </div>
      <p className="text-on-surface-variant mt-1 truncate text-xs">
        {hideAddresses ? t('privacy.hidden') : service.baseUrl}
      </p>
    </div>
  );
}

export type ToggleOptions = {
  key: string;
  label: string;
  description?: string;
  divider?: boolean;
  preferences: Record<string, string | number | boolean>;
  t: (key: string, params?: Record<string, string | number>) => string;
  onPreference: (key: string, value: string | number | boolean) => void;
};

// eslint-disable-next-line react-refresh/only-export-components
export function toggle({
  key,
  label,
  description,
  divider = false,
  preferences,
  t,
  onPreference,
}: ToggleOptions) {
  const value = Boolean(preferences[key]);
  return (
    <SettingRow
      key={key}
      title={t(label)}
      description={description ? t(description) : undefined}
      divider={divider}
    >
      <Switch
        modelValue={value}
        label={t(label)}
        onChange={(checked) => onPreference(key, checked)}
      />
    </SettingRow>
  );
}

/** Section wrapper with heading and icon - M3E style */
export function Section({
  id,
  title,
  icon,
  children,
  hideHeader = false,
}: {
  id: string;
  title: string;
  icon: string;
  children: ReactNode;
  hideHeader?: boolean;
}) {
  return (
    <section
      id={id}
      aria-labelledby={hideHeader ? undefined : `${id}-title`}
      aria-label={hideHeader ? title : undefined}
      className={hideHeader ? undefined : 'bg-surface-container rounded-4xl p-4 sm:p-6'}
    >
      {!hideHeader && (
        <header className="mb-4 flex items-center gap-3">
          <span className="bg-primary-container text-on-primary-container grid size-10 shrink-0 place-items-center rounded-2xl">
            <Icon icon={icon} size={20} />
          </span>
          <h2 id={`${id}-title`} className="text-title-large tracking-tight">
            {title}
          </h2>
        </header>
      )}
      {children}
    </section>
  );
}
