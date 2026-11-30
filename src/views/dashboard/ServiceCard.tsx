import { memo } from 'react';
import {
  AppIconButton,
  Avatar,
  Card,
  DropdownMenu,
  StatusDot as StatusBadge,
} from '@/components/ui';
import { displayName, type Service, type Translate } from '@/views/shared/types';
import { Icon } from '@/components/ui/icon';
import { useUi } from '@/stores/ui';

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
  onOrganize,
}: ServiceCardProps) {
  const status = service.monitoringPaused ? 'paused' : service.health;
  const currentGroup = service.group?.trim().toLowerCase() ?? '';
  const monochrome = useUi((s) => s.monochromeServiceIcons);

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
        </span>
        <StatusBadge
          state={status}
          label={
            service.monitoringPaused
              ? t('settings.monitoringPaused')
              : service.error
                ? service.error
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
    before.health === after.health
  );
}
