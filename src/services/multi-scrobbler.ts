import { fetchBackendSnapshot } from './backend';
import { t } from '../lib/i18n';
import type {
  Health,
  ItemStatus,
  ServiceAdapter,
  ServiceConfig,
  ServiceSnapshot,
  Tone,
} from './types';
import type { MultiScrobblerSnapshot } from '../types/generated/MultiScrobblerSnapshot';
import type { MultiScrobblerStat } from '../types/generated/MultiScrobblerStat';
import type { MultiScrobblerItem } from '../types/generated/MultiScrobblerItem';

const nullToUndef = <T>(v: T | null | undefined): T | undefined => (v === null ? undefined : v);

export function multiScrobbler(c: ServiceConfig): ServiceAdapter {
  return {
    async snapshot(): Promise<ServiceSnapshot> {
      const data = (await fetchBackendSnapshot(c)) as MultiScrobblerSnapshot;
      return {
        health: (data.health === 'ok' || data.health === 'warn' || data.health === 'bad'
          ? data.health
          : 'ok') as Health,
        stats: data.stats.map((s: MultiScrobblerStat) => ({
          label: t(s.label),
          value: s.value,
          hint: nullToUndef(s.hint),
          icon: nullToUndef(s.icon),
          tone: s.tone as Tone | undefined,
        })),
        itemsTitle: t(data.itemsTitle),
        emptyText: t(data.emptyText),
        items: data.items.map((i: MultiScrobblerItem) => ({
          id: i.id,
          title: i.title,
          subtitle: i.subtitle ? t(i.subtitle) : undefined,
          trailing: nullToUndef(i.trailing),
          status: i.status as ItemStatus | undefined,
          icon: nullToUndef(i.icon),
        })),
      };
    },
  };
}
