import { fetchBackendSnapshot, runBackendAction } from './backend';
import { t } from '../lib/i18n';
import type {
  Health,
  ItemStatus,
  ServiceAdapter,
  ServiceConfig,
  ServiceSnapshot,
  Tone,
} from './types';
import type { AdGuardSnapshot } from '../types/generated/AdGuardSnapshot';
import type { AdGuardStat } from '../types/generated/AdGuardStat';
import type { AdGuardItem } from '../types/generated/AdGuardItem';

const nullToUndef = <T>(v: T | null | undefined): T | undefined => (v === null ? undefined : v);

export function adguard(c: ServiceConfig): ServiceAdapter {
  return {
    async snapshot(): Promise<ServiceSnapshot> {
      const data = (await fetchBackendSnapshot(c)) as AdGuardSnapshot;
      return {
        health: (data.health === 'ok' || data.health === 'warn' || data.health === 'bad'
          ? data.health
          : 'ok') as Health,
        stats: data.stats.map((s: AdGuardStat) => ({
          label: t(s.label),
          value: s.value,
          hint: nullToUndef(s.hint),
          icon: nullToUndef(s.icon),
          tone: s.tone as Tone | undefined,
        })),
        itemsTitle: t(data.itemsTitle),
        emptyText: t(data.emptyText),
        items: data.items.map((i: AdGuardItem) => ({
          id: i.id,
          title: t(i.title),
          subtitle: nullToUndef(i.subtitle),
          trailing: nullToUndef(i.trailing),
          status: i.status as ItemStatus | undefined,
          icon: nullToUndef(i.icon),
        })),
      };
    },
    actions: [
      {
        id: 'pause',
        label: t('ag.pause'),
        icon: 'material-symbols:pause-circle-rounded',
        run: async () => {
          await runBackendAction(c, 'pause');
          return t('ag.paused');
        },
      },
      {
        id: 'resume',
        label: t('ag.resume'),
        icon: 'material-symbols:shield-rounded',
        run: async () => {
          await runBackendAction(c, 'resume');
          return t('ag.resumed');
        },
      },
    ],
  };
}
