import { useMemo, useState, useCallback } from 'react';
import { createAdapter, META } from '@/services/registry';
import type { ServiceConfig, ServiceType } from '@/services/types';
import type { Translate } from '@/views/shared/types';
import { AppButton, TextField, Dialog, Checkbox, SettingRow, AppCallout } from '@/components/ui';
import { cn } from '@/lib/m3e/cn';
import { Icon } from '@/components/ui/icon';
import { isServerMode } from '@/lib/transport';

export type ServiceDraft = Omit<ServiceConfig, 'id'>;
type TestResult = { ok: boolean; text: string } | null;

// Service categories for better organization
const SERVICE_CATEGORIES: Record<string, ServiceType[]> = {
  media: [
    'jellyfin',
    'navidrome',
    'sonarr',
    'radarr',
    'lidarr',
    'readarr',
    'prowlarr',
    'bazarr',
    'jellyseerr',
    'immich',
  ],
  monitoring: ['kuma', 'gatus', 'speedtest', 'cup', 'wud', 'adguard', 'multi-scrobbler', 'myspeed'],
  download: ['qbittorrent'],
  network: ['pihole'],
};

const CATEGORY_LABELS: Record<string, string> = {
  media: 'Media & Entertainment',
  monitoring: 'Monitoring & Utilities',
  download: 'Download Clients',
  network: 'Network & Security',
};

function blank(): ServiceDraft {
  return {
    type: 'jellyfin',
    name: '',
    alias: '',
    baseUrl: '',
    token: '',
    username: '',
    password: '',
    slug: '',
    insecure: false,
  };
}

interface ServiceModalFormProps {
  service?: ServiceConfig;
  hideAddresses: boolean;
  t: Translate;
  onClose: () => void;
  onSave: (draft: ServiceDraft, existing?: ServiceConfig) => Promise<void>;
}

/** Internal form component. Remounts when `key` changes, resetting all state. */
function ServiceModalForm({ service, hideAddresses, t, onClose, onSave }: ServiceModalFormProps) {
  const [draft, setDraft] = useState<ServiceDraft>(() => {
    const next = service ? { ...blank(), ...service } : blank();
    if (!service) next.name = META[next.type].label;
    return next;
  });
  const [nameTouched, setNameTouched] = useState(Boolean(service));
  const [error, setError] = useState('');
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<TestResult>(null);
  const [reveal, setReveal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showTypePicker, setShowTypePicker] = useState(!service);
  const meta = useMemo(() => META[draft.type], [draft.type]);
  const serverMode = isServerMode();

  const update = useCallback(
    <K extends keyof ServiceDraft>(key: K, value: ServiceDraft[K]) =>
      setDraft((current) => ({ ...current, [key]: value })),
    []
  );

  function chooseType(type: ServiceType) {
    setDraft((current) => ({
      ...current,
      type,
      ...(!nameTouched ? { name: META[type].label } : {}),
    }));
    setResult(null);
    setShowTypePicker(false);
  }

  function normalize(): ServiceDraft {
    const name = draft.name.trim();
    if (!name) throw new Error(t('modal.err.name'));
    let baseUrl = draft.baseUrl.trim();
    if (!baseUrl) throw new Error(t('modal.err.url'));
    if (!/^https?:\/\//i.test(baseUrl)) baseUrl = `http://${baseUrl}`;
    try {
      new URL(baseUrl);
    } catch {
      throw new Error(t('modal.err.badUrl'));
    }

    const normalized: ServiceDraft = {
      type: draft.type,
      name,
      alias: draft.alias?.trim() || undefined,
      baseUrl: baseUrl.replace(/\/+$/, ''),
      insecure: Boolean(draft.insecure),
    };

    // In server mode, when updating an existing service, credentials are optional
    // (server keeps existing ones if omitted). On create, or in other modes,
    // they are still required according to the service meta.
    const isUpdateInServerMode = Boolean(service && serverMode);
    const requireAuth = !isUpdateInServerMode;

    if (meta.fields.includes('token')) {
      if (!draft.token?.trim() && requireAuth)
        throw new Error(
          t('modal.err.required', { field: t(meta.tokenLabel ?? 'meta.jellyfin.tokenLabel') })
        );
      if (draft.token?.trim()) normalized.token = draft.token.trim();
    }
    if (meta.fields.includes('username')) {
      if (!draft.username?.trim() && requireAuth && !meta.authOptional)
        throw new Error(t('modal.err.required', { field: t('modal.user') }));
      if (draft.username?.trim()) normalized.username = draft.username.trim();
    }
    if (meta.fields.includes('password')) {
      if (!draft.password && requireAuth && !meta.authOptional)
        throw new Error(t('modal.err.required', { field: t('modal.pass') }));
      if (draft.password) normalized.password = draft.password;
    }
    if (meta.fields.includes('slug')) {
      const slug =
        (draft.slug ?? '')
          .trim()
          .replace(/[?#].*$/, '')
          .replace(/\/+$/, '')
          .split('/')
          .pop() ?? '';
      if (!slug) throw new Error(t('modal.err.required', { field: t('modal.slug') }));
      normalized.slug = slug;
    }
    return normalized;
  }

  async function testConnection() {
    setError('');
    setResult(null);
    let config: ServiceDraft;
    try {
      config = normalize();
    } catch (cause) {
      setError((cause as Error).message);
      return;
    }
    setTesting(true);
    try {
      const adapter = await createAdapter({ ...config, id: service?.id ?? 'test' });
      const snapshot = await adapter.snapshot();
      setResult({ ok: true, text: t('modal.tested', { n: snapshot.stats.length }) });
    } catch (cause) {
      setResult({ ok: false, text: (cause as Error).message });
    } finally {
      setTesting(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    try {
      setSaving(true);
      await onSave(normalize(), service);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setSaving(false);
    }
  }

  // Current service type display (when not picking)
  const currentTypeMeta = META[draft.type];

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {/* Service Type Picker / Display */}
      {!service && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-label-large text-on-surface font-medium">{t('modal.type')}</h3>
            <AppButton
              type="button"
              variant="text"
              size="small"
              icon="material-symbols:edit-rounded"
              onClick={() => setShowTypePicker(true)}
              aria-label={t('modal.changeType')}
            />
          </div>

          {showTypePicker ? (
            // Visual grid of service types
            <div className="space-y-4" role="group" aria-label={t('modal.type')}>
              {Object.entries(SERVICE_CATEGORIES).map(([categoryKey, types]) => (
                <div key={categoryKey} className="space-y-2">
                  <p className="text-label-small text-on-surface-variant font-medium tracking-wide uppercase">
                    {t(`category.${categoryKey}`) || CATEGORY_LABELS[categoryKey]}
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                    {types.map((type) => {
                      const meta = META[type];
                      const isSelected = draft.type === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          aria-label={meta.label}
                          onClick={() => chooseType(type)}
                          className={cn(
                            'relative flex flex-col items-center gap-2 rounded-2xl p-3 transition-all',
                            'border-2',
                            isSelected
                              ? 'bg-primary-container border-primary text-on-primary-container shadow-elevation-1'
                              : 'bg-surface-container-highest border-outline-variant text-on-surface hover:bg-surface-container-high hover:border-outline',
                            'focus-visible:ring-primary focus-visible:ring-2 focus-visible:outline-none'
                          )}
                        >
                          <div
                            className="flex h-10 w-10 items-center justify-center rounded-xl"
                            style={{ backgroundColor: `${meta.color}20`, color: meta.color }}
                          >
                            <Icon icon={meta.icon} size={22} />
                          </div>
                          <span className="text-body-small max-w-full truncate text-center font-medium">
                            {meta.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            // Compact selected type display
            <div
              className={cn(
                'flex items-center gap-3 rounded-2xl p-3 transition-colors',
                'border-primary bg-primary-container text-on-primary-container border-2'
              )}
              style={{
                borderColor: currentTypeMeta.color,
                backgroundColor: `${currentTypeMeta.color}20`,
              }}
            >
              <div
                className="flex h-10 w-10 items-center justify-center rounded-xl"
                style={{ backgroundColor: currentTypeMeta.color, color: 'white' }}
              >
                <Icon icon={currentTypeMeta.icon} size={22} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-body-medium truncate font-medium">{currentTypeMeta.label}</p>
                <p className="text-body-small truncate">{t(currentTypeMeta.description)}</p>
              </div>
              <AppButton
                type="button"
                variant="tonal"
                size="small"
                icon="material-symbols:edit-rounded"
                onClick={() => setShowTypePicker(true)}
                aria-label={t('modal.changeType')}
              >
                {t('modal.change')}
              </AppButton>
            </div>
          )}

          <p
            className="text-body-small text-on-surface-variant mt-1"
            style={{ marginLeft: 'var(--md-sys-spacing-4)' }}
          >
            {t(meta.description)}
          </p>
        </div>
      )}

      {/* Basic Fields */}
      <TextField
        label={t('modal.name')}
        value={draft.name}
        onChange={(event) => {
          setNameTouched(true);
          update('name', event.target.value);
        }}
        autoComplete="off"
        autoFocus
      />

      <TextField
        label={t('modal.alias')}
        value={draft.alias}
        onChange={(event) => update('alias', event.target.value)}
        placeholder={t('modal.aliasPlaceholder')}
        helperText={t('modal.aliasHint')}
        autoComplete="off"
      />

      <TextField
        label={t('modal.address')}
        value={draft.baseUrl}
        onChange={(event) => update('baseUrl', event.target.value)}
        type={hideAddresses && !reveal ? 'password' : 'text'}
        placeholder={meta.urlPlaceholder}
        autoComplete="off"
        spellCheck={false}
        trailingIcon={
          hideAddresses && (
            <button
              type="button"
              className={cn(
                'hover:bg-surface-container rounded-full p-2',
                'focus-visible:ring-primary focus-visible:ring-2 focus-visible:outline-none'
              )}
              onClick={() => setReveal((v) => !v)}
              aria-label={t(reveal ? 'modal.hideAddress' : 'modal.showAddress')}
            >
              <Icon
                icon={
                  reveal
                    ? 'material-symbols:visibility-off-rounded'
                    : 'material-symbols:visibility-rounded'
                }
                size={20}
              />
            </button>
          )
        }
      />

      {/* Authentication Fields */}
      {meta.fields.includes('token') && (
        <TextField
          label={t(meta.tokenLabel ?? 'modal.token')}
          value={draft.token}
          onChange={(event) => update('token', event.target.value)}
          type="password"
          autoComplete="new-password"
          helperText={
            serverMode && service
              ? t('modal.serverKeepCredentials')
              : meta.tokenHint
                ? t(meta.tokenHint)
                : undefined
          }
        />
      )}

      {meta.fields.includes('username') && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            label={t('modal.user')}
            value={draft.username}
            onChange={(event) => update('username', event.target.value)}
            autoComplete="off"
            helperText={serverMode && service ? t('modal.serverKeepCredentials') : undefined}
          />
          <TextField
            label={t('modal.pass')}
            value={draft.password}
            onChange={(event) => update('password', event.target.value)}
            type="password"
            autoComplete="new-password"
            helperText={serverMode && service ? t('modal.serverKeepCredentials') : undefined}
          />
        </div>
      )}

      {meta.authOptional && (
        <p className="text-body-small text-on-surface-variant">{t('modal.authOptional')}</p>
      )}

      {meta.fields.includes('slug') && (
        <TextField
          label={t('modal.slug')}
          value={draft.slug}
          onChange={(event) => update('slug', event.target.value)}
          placeholder="server"
          autoComplete="off"
          spellCheck={false}
          helperText={meta.slugHint ? t(meta.slugHint) : undefined}
        />
      )}

      <div className="border-outline-variant/60 border-t pt-1">
        <SettingRow title={t('modal.insecure')}>
          <Checkbox
            checked={Boolean(draft.insecure)}
            onChange={(checked) => update('insecure', checked)}
            label={t('modal.insecure')}
          />
        </SettingRow>
      </div>

      {/* Error/Result Messages */}
      {error && (
        <AppCallout variant="error" icon="material-symbols:error-rounded" className="text-sm">
          {error}
        </AppCallout>
      )}

      {result && (
        <AppCallout
          variant={result.ok ? 'primary' : 'error'}
          icon={
            result.ok ? 'material-symbols:check-circle-rounded' : 'material-symbols:error-rounded'
          }
          className="text-sm"
        >
          {result.text}
        </AppCallout>
      )}

      {/* Action Buttons */}
      <div className="border-outline-variant mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <AppButton
          type="button"
          variant="outlined"
          icon="material-symbols:network-check-rounded"
          loading={testing}
          onClick={() => void testConnection()}
        >
          {testing ? t('common.loading') : t('modal.test')}
        </AppButton>
        <div className="flex justify-end gap-2">
          <AppButton type="button" variant="text" onClick={onClose}>
            {t('modal.cancel')}
          </AppButton>
          <AppButton
            type="submit"
            variant="filled"
            icon="material-symbols:save-rounded"
            loading={saving}
          >
            {saving ? t('common.loading') : t(service ? 'modal.save' : 'modal.add')}
          </AppButton>
        </div>
      </div>
    </form>
  );
}

export default function ServiceModal({
  open,
  service,
  hideAddresses,
  t,
  onClose,
  onSave,
}: {
  open: boolean;
  service?: ServiceConfig;
  hideAddresses: boolean;
  t: Translate;
  onClose: () => void;
  onSave: (draft: ServiceDraft, existing?: ServiceConfig) => Promise<void>;
}) {
  // Key changes when dialog opens/closes or service changes -> remounts form, resetting state
  const formKey = `${open}-${service?.id ?? 'new'}`;

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => !isOpen && onClose()}
      title={t(service ? 'modal.titleEdit' : 'modal.titleAdd')}
      maxWidth="md"
      description={!service ? t('modal.addDescription') : undefined}
    >
      <ServiceModalForm
        key={formKey}
        service={service}
        hideAddresses={hideAddresses}
        t={t}
        onClose={onClose}
        onSave={onSave}
      />
    </Dialog>
  );
}
