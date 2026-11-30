import { fetchBackendSnapshot } from './backend';
import { t } from '../lib/i18n';
import type {
  DetailItem,
  Health,
  ItemStatus,
  ServiceAdapter,
  ServiceConfig,
  ServiceSnapshot,
  Tone,
} from './types';
import type { JellyseerrSnapshot } from '../types/generated/JellyseerrSnapshot';

export function jellyseerr(c: ServiceConfig): ServiceAdapter {
  return {
    async snapshot(): Promise<ServiceSnapshot> {
      const data = (await fetchBackendSnapshot(c)) as JellyseerrSnapshot;
      return {
        health: (data.health === 'ok' || data.health === 'warn' || data.health === 'bad'
          ? data.health
          : 'ok') as Health,
        stats: data.stats.map((s) => ({
          label: t(s.label),
          value: s.value,
          hint: s.hint ?? undefined,
          icon: s.icon ?? undefined,
          tone: s.tone as Tone | undefined,
        })),
        itemsTitle: t(data.itemsTitle),
        emptyText: t(data.emptyText),
        items: data.items.map((i): DetailItem => {
          const subtitle = i.subtitle
            ? i.subtitle
                .split(' · ')
                .map((part) => t(part))
                .join(' · ')
            : undefined;
          return {
            id: i.id,
            title: t(i.title),
            subtitle,
            trailing: i.trailing ?? undefined,
            status: i.status as ItemStatus | undefined,
          };
        }),
      };
    },
  };
}
