import { fetchBackendSnapshot } from './backend';
import type {
  Health,
  ItemStatus,
  ServiceAdapter,
  ServiceConfig,
  ServiceSnapshot,
  Tone,
} from './types';
import type { GatusSnapshot } from '../types/generated/GatusSnapshot';

export function gatus(c: ServiceConfig): ServiceAdapter {
  return {
    async snapshot(): Promise<ServiceSnapshot> {
      const data = (await fetchBackendSnapshot(c)) as GatusSnapshot;
      return {
        health: (data.health === 'ok' || data.health === 'warn' || data.health === 'bad'
          ? data.health
          : 'ok') as Health,
        stats: data.stats.map((s) => ({
          label: s.label,
          value: s.value,
          hint: s.hint ?? undefined,
          icon: s.icon ?? undefined,
          tone: s.tone as Tone | undefined,
        })),
        itemsTitle: data.itemsTitle,
        emptyText: data.emptyText,
        items: data.items.map((i) => ({
          id: i.id,
          title: i.title,
          subtitle: i.subtitle ?? undefined,
          trailing: i.trailing ?? undefined,
          status: i.status as ItemStatus | undefined,
        })),
      };
    },
  };
}
