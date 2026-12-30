import { memo } from 'react';
import {
  AppIconButton,
  Avatar,
  Badge,
  Card,
  DropdownMenu,
  StatusDot as StatusBadge,
} from '@/components/ui';
import { displayName, type Service, type Translate } from '@/views/shared/types';
import { Icon } from '@/components/ui/icon';
import { useUi } from '@/stores/ui';
import { locale } from '@/lib/i18n';

interface ServiceCardProps {
  service: Service;
  index: number;
  sectionServicesLength: number;
  groups: string[];
  hideAddresses?: boolean;
  t: Translate;
  onOpen?: (id: string) => void;
  onFavorite?: (service: Service) => void;
  onMove?: (id: string, offset: -1 | 1) => void;
  onAlias?: (service: Service) => void;
  onMonitoring?: (id: string, paused: boolean) => void;
  onAlertsToggle?: (id: string, enabled: boolean) => void;
  onOrganize?: (id: string, group: string, favorite: boolean) => void;
}

export const ServiceCard = memo(function ServiceCard({
  service,
  index,
  sectionServicesLength,
  groups,
  hideAddresses,
  t,
  onOpen,
  onFavorite,
  onMove,
  onAlias,
  onMonitoring,
  onAlertsToggle,
  onOrganize,
}: ServiceCardProps) {
  const status = service.monitoringPaused
    ? 'paused'
    : service.health === 'bad'
      ? 'bad'
      : service.stale
        ? 'warn'
        : service.health;
  const currentGroup = service.group?.trim().toLowerCase() ?? '';
  const monochrome = useUi((s) => s.monochromeServiceIcons);
  const checkedAt = service.lastCheckedAt
    ? new Intl.DateTimeFormat(locale.value, { hour: 'numeric', minute: '2-digit' }).format(
        service.lastCheckedAt
      )
    : undefined;
  const responseTime =
    service.responseTimeMs === undefined
      ? undefined
      : service.responseTimeMs >= 1_000
        ? `${(service.responseTimeMs / 1_000).toFixed(1)} s`
        : `${Math.round(service.responseTimeMs)} ms`;
  const alertsEnabled = service.alertsEnabled !== false;

  return (
    <Card
      as="article"
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', service.id);
        event.dataTransfer.effectAllowed = 'move';
      }}
      className="hover:shadow-elevation-1 min-w-0 flex-row items-center gap-3 p-3"
    >
      <button
        type="button"
        onClick={() => onOpen?.(service.id)}
        className="focus-visible:focus-ring flex min-w-0 flex-1 items-center gap-3 rounded-2xl text-left"
      >
        {monochrome ? (
          <span className="bg-surface-container-high text-on-surface grid size-10 place-items-center rounded-full">
            <Icon icon={service.icon} size={20} />
          </span>
        ) : (
          <Avatar
            src={service.logo}
            alt={displayName(service)}
            fallback={displayName(service)}
            size="md"
          />
        )}
        <span className="min-w-0 flex-1">
          <span className="text-title-small text-on-surface block truncate font-semibold">
            {displayName(service)}
          </span>
          <span className="text-body-small text-on-surface-variant block truncate">
            {hideAddresses ? service.typeLabel : `${service.typeLabel} · ${service.baseUrl}`}
          </span>
          {(checkedAt || responseTime || service.stale) && (
            <span className="text-label-small text-on-surface-variant mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
              {checkedAt && <span>{t('home.lastCheckedAt', { time: checkedAt })}</span>}
              {responseTime && <span>{t('home.responseTime', { duration: responseTime })}</span>}
              {service.stale && (
                <Badge variant="warning" size="small">
                  {t('home.dataStale')}
                </Badge>
              )}
            </span>
          )}
        </span>
        <StatusBadge
          state={status}
          label={
            service.monitoringPaused
              ? t('settings.monitoringPaused')
              : service.health === 'bad'
                ? (service.error ?? t('state.bad'))
                : service.stale
                  ? t('home.dataStale')
                  : t(`state.${service.health}`)
          }
        />
      </button>

      <div className="flex shrink-0 items-center gap-1">
        <AppIconButton
          icon={
            service.favorite
              ? 'material-symbols:star-rounded'
              : 'material-symbols:star-outline-rounded'
          }
          filledIcon="material-symbols:star-rounded"
          label={t(service.favorite ? 'home.unfavorite' : 'home.favorite')}
          pressed={service.favorite}
          variant={service.favorite ? 'tonal' : 'standard'}
          onClick={() => onFavorite?.(service)}
        />
        <DropdownMenu
          id={`service-actions-${service.id}`}
          trigger={
            <AppIconButton
              icon="material-symbols:more-vert-rounded"
              label={t('settings.serviceActions')}
            />
          }
        >
          <DropdownMenu.Item
            icon={
              service.monitoringPaused
                ? 'material-symbols:play-arrow-rounded'
                : 'material-symbols:pause-rounded'
            }
            onClick={() => onMonitoring?.(service.id, !service.monitoringPaused)}
          >
            {t(
              service.monitoringPaused ? 'settings.resumeMonitoring' : 'settings.pauseMonitoring',
              { name: displayName(service) }
            )}
          </DropdownMenu.Item>
          <DropdownMenu.Item
            icon={
              alertsEnabled
                ? 'material-symbols:notifications-active-rounded'
                : 'material-symbols:notifications-off-rounded'
            }
            onClick={() => onAlertsToggle?.(service.id, !alertsEnabled)}
          >
            {t(alertsEnabled ? 'notification.disableForService' : 'notification.enableForService', {
              name: displayName(service),
            })}
          </DropdownMenu.Item>
          <DropdownMenu.Item
            icon="material-symbols:edit-rounded"
            onClick={() => onAlias?.(service)}
          >
            {t('modal.alias')}
          </DropdownMenu.Item>
          <DropdownMenu.Separator />
          <DropdownMenu.Item
            icon={
              !service.favorite && !currentGroup
                ? 'material-symbols:check-rounded'
                : 'material-symbols:folder-outline-rounded'
            }
            onClick={() => onOrganize?.(service.id, '', false)}
          >
            {t('settings.noGroup')}
          </DropdownMenu.Item>
          {groups.map((group) => {
            const selected = !service.favorite && currentGroup === group.trim().toLowerCase();
            return (
              <DropdownMenu.Item
                key={group}
                icon={
                  selected
                    ? 'material-symbols:check-rounded'
                    : 'material-symbols:folder-outline-rounded'
                }
                onClick={() => onOrganize?.(service.id, group, false)}
              >
                {group}
              </DropdownMenu.Item>
            );
          })}
          <DropdownMenu.Separator />
          <DropdownMenu.Item
            icon="material-symbols:keyboard-arrow-up-rounded"
            onClick={() => onMove?.(service.id, -1)}
            disabled={!index}
          >
            {t('home.moveUp')}
          </DropdownMenu.Item>
          <DropdownMenu.Item
            icon="material-symbols:keyboard-arrow-down-rounded"
            onClick={() => onMove?.(service.id, 1)}
            disabled={index === sectionServicesLength - 1}
          >
            {t('home.moveDown')}
          </DropdownMenu.Item>
        </DropdownMenu>
        <Icon
          icon="material-symbols:drag-indicator"
          size={20}
          className="text-on-surface-variant/60 hidden sm:block"
          aria-hidden="true"
        />
      </div>
    </Card>
  );
}, areServiceCardPropsEqual);

function areServiceCardPropsEqual(previous: ServiceCardProps, next: ServiceCardProps): boolean {
  const before = previous.service;
  const after = next.service;
  return (
    previous.index === next.index &&
    previous.sectionServicesLength === next.sectionServicesLength &&
    previous.groups === next.groups &&
    previous.hideAddresses === next.hideAddresses &&
    previous.t === next.t &&
    previous.onOpen === next.onOpen &&
    previous.onFavorite === next.onFavorite &&
    previous.onMove === next.onMove &&
    previous.onAlias === next.onAlias &&
    previous.onMonitoring === next.onMonitoring &&
    previous.onAlertsToggle === next.onAlertsToggle &&
    previous.onOrganize === next.onOrganize &&
    before.id === after.id &&
    before.name === after.name &&
    before.alias === after.alias &&
    before.typeLabel === after.typeLabel &&
    before.logo === after.logo &&
    before.baseUrl === after.baseUrl &&
    before.group === after.group &&
    before.favorite === after.favorite &&
    before.monitoringPaused === after.monitoringPaused &&
    before.alertsEnabled === after.alertsEnabled &&
    before.lastCheckedAt === after.lastCheckedAt &&
    before.lastSuccessAt === after.lastSuccessAt &&
    before.responseTimeMs === after.responseTimeMs &&
    before.stale === after.stale &&
    before.health === after.health
  );
}
