import { ActionButton, Section, type Translate } from '@/views/shared/types';
import { AppCallout } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { useUpdateCheck } from './useUpdateCheck';

type AboutSectionProps = {
  t: Translate;
};

export function AboutSection({ t }: AboutSectionProps) {
  const { updateState, latestVersion, checkForUpdates, currentVersion } = useUpdateCheck();

  return (
    <Section
      id="settings-about"
      title={t('settings.about')}
      icon="material-symbols:info-rounded"
      hideHeader
    >
      <div className="flex min-w-0 items-center gap-4">
        <img
          src="/floria-selfhub.png"
          alt={t('settings.aboutLogoAlt')}
          className="size-16 rounded-2xl"
        />
        <div className="min-w-0">
          <h3 className="text-title-large font-semibold wrap-break-word">Floria SelfHub</h3>
          <p className="text-on-surface-variant text-body-small wrap-break-word">
            {t('settings.aboutTagline')}
          </p>
          <p className="text-on-surface-variant text-body-small mt-1">
            {t('settings.aboutVersion', { version: currentVersion })}
          </p>
        </div>
      </div>
      <p className="text-on-surface-variant text-body-small mt-4 wrap-break-word">
        {t('settings.aboutPrivacy')}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <ActionButton
          variant="tonal"
          icon="material-symbols:system-update-rounded"
          onClick={checkForUpdates}
          disabled={updateState === 'checking'}
        >
          {updateState === 'checking'
            ? t('settings.aboutCheckingUpdates')
            : t('settings.aboutCheckUpdates')}
        </ActionButton>
        {updateState === 'up-to-date' && (
          <AppCallout
            variant="surface"
            icon="material-symbols:check-circle-rounded"
            className="text-body-small"
          >
            {t('settings.aboutUpToDate', { version: currentVersion })}
          </AppCallout>
        )}
        {updateState === 'update-available' && (
          <AppCallout
            variant="primary"
            icon="material-symbols:system-update-rounded"
            className="text-body-small flex flex-wrap items-center gap-2"
          >
            <span>{t('settings.aboutUpdateAvailable', { version: latestVersion })}</span>
            <a
              href="https://github.com/Floria-Apps/Floria-selfhub/releases/latest"
              target="_blank"
              rel="noreferrer"
              className="bg-secondary-container text-on-secondary-container hover:bg-secondary-container/80 focus-visible:focus-ring text-label-large inline-flex min-h-10 items-center gap-2 rounded-full px-4 py-2 font-medium"
            >
              <Icon icon="material-symbols:download-rounded" size={18} />
              {t('settings.aboutDownloadUpdate')}
            </a>
          </AppCallout>
        )}
        {updateState === 'error' && (
          <AppCallout
            variant="error"
            icon="material-symbols:error-rounded"
            className="text-body-small"
          >
            {t('settings.aboutUpdateCheckFailed')}
          </AppCallout>
        )}
      </div>

      <div className="mt-6 grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        <LinkWithIcon
          icon="material-symbols:code-rounded"
          href="https://github.com/Floria-Apps/Floria-selfhub"
          label={t('settings.aboutSource')}
          desc={t('settings.aboutSourceDesc')}
        />
        <LinkWithIcon
          icon="material-symbols:history-rounded"
          href="https://github.com/Floria-Apps/Floria-selfhub/releases"
          label={t('settings.aboutReleases')}
          desc={t('settings.aboutReleasesDesc')}
        />
        <LinkWithIcon
          icon="material-symbols:bug-report-rounded"
          href="https://github.com/Floria-Apps/Floria-selfhub/issues/new/choose"
          label={t('settings.aboutReportIssue')}
          desc={t('settings.aboutReportIssueDesc')}
        />
        <LinkWithIcon
          icon="material-symbols:gavel-rounded"
          href="https://github.com/Floria-Apps/Floria-selfhub/blob/main/LICENSE"
          label={t('settings.aboutLicense')}
          desc={t('settings.aboutLicenseDesc')}
        />
      </div>
    </Section>
  );
}

function LinkWithIcon({
  icon,
  href,
  label,
  desc,
}: {
  icon: string;
  href: string;
  label: string;
  desc: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="bg-secondary-container text-on-secondary-container hover:bg-secondary-container/80 focus-visible:focus-ring flex min-h-24 min-w-0 flex-col items-center justify-center gap-2 rounded-3xl px-4 py-4 text-center transition-colors"
    >
      <Icon icon={icon} size={20} />
      <span className="text-label-large max-w-full font-medium wrap-break-word">{label}</span>
      <span className="text-body-small text-on-surface-variant max-w-full wrap-break-word">
        {desc}
      </span>
    </a>
  );
}
