import { memo } from 'react';
import { AppCallout, AppIconButton, Badge, StatusDot as StatusBadge } from '@/components/ui';
import { displayName, type Service, type Translate } from '@/views/shared/types';

interface AttentionSectionProps {
  attention: Service[];
  t: Translate;
  onOpen?: (id: string) => void;
  onRefresh?: (id: string) => void;
}

export const AttentionSection = memo(function AttentionSection({
  attention,
  t,
  onOpen,
  onRefresh,
}: AttentionSectionProps) {
  return (
    <section className="mt-6" aria-labelledby="attention-title">
      <AppCallout
        variant="surface"
        icon="material-symbols:priority-high-rounded"
        className="mb-3 flex items-center gap-2"
      >
        <strong id="attention-title" className="flex-1">
          {t('home.attentionTitle')}
        </strong>
        <Badge variant="error" size="small">
          {attention.length}
        </Badge>
      </AppCallout>
      <ul
        className="divide-outline-variant/30 bg-surface-container divide-y overflow-hidden rounded-2xl"
        role="list"
      >
        {attention.map((service) => (
          <li key={service.id} className="flex min-w-0 items-center gap-3 p-3">
            <button
              type="button"
              onClick={() => onOpen?.(service.id)}
              className="focus-visible:focus-ring flex min-w-0 flex-1 items-center gap-3 rounded-2xl text-left"
            >
              <span className="min-w-0 flex-1">
                <span className="text-title-small block truncate font-medium">
                  {displayName(service)}
                </span>
                <span className="text-body-small text-on-surface-variant block truncate">
                  {service.stale
                    ? t('home.dataStale')
                    : service.error || t(`state.${service.health}`)}
                </span>
              </span>
              <StatusBadge
                state={service.stale ? 'warn' : service.health}
                label={t(service.stale ? 'home.dataStale' : `state.${service.health}`)}
              />
            </button>
            <AppIconButton
              icon="material-symbols:refresh-outline-rounded"
              filledIcon="material-symbols:refresh-rounded"
              label={t('home.retryService', { name: displayName(service) })}
              onClick={() => onRefresh?.(service.id)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
});
