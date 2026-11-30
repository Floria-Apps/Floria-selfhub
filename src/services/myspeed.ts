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
import type { MySpeedSnapshot } from '../types/generated/MySpeedSnapshot';
import type { MySpeedStat } from '../types/generated/MySpeedStat';
import type { MySpeedItem } from '../types/generated/MySpeedItem';

const nullToUndef = <T>(v: T | null | undefined): T | undefined => (v === null ? undefined : v);

export function myspeed(c: ServiceConfig): ServiceAdapter {
  return {
    async snapshot(): Promise<ServiceSnapshot> {
      const data = (await fetchBackendSnapshot(c)) as MySpeedSnapshot;
      return {
        health: (data.health === 'ok' || data.health === 'warn' || data.health === 'bad'
          ? data.health
          : 'ok') as Health,
        stats: data.stats.map((s: MySpeedStat) => ({
          label: t(s.label),
          value: s.value,
          hint: nullToUndef(s.hint),
          icon: nullToUndef(s.icon),
          tone: s.tone as Tone | undefined,
        })),
        itemsTitle: t(data.itemsTitle),
        emptyText: t(data.emptyText),
        items: data.items.map((i: MySpeedItem) => ({
          id: i.id,
          title: i.title,
          subtitle: nullToUndef(i.subtitle),
          trailing: nullToUndef(i.trailing),
          status: i.status as ItemStatus | undefined,
          icon: nullToUndef(i.icon),
        })),
      };
    },
    actions: [
      {
        id: 'run',
        label: t('ms.run'),
        icon: 'material-symbols:play-arrow-rounded',
        run: async () => {
          await runBackendAction(c, 'run');
          return t('ms.started');
        },
      },
      {
        id: 'pause',
        label: t('ms.pause'),
        icon: 'material-symbols:pause-rounded',
        run: async () => {
          await runBackendAction(c, 'pause');
          return t('ms.paused');
        },
      },
      {
        id: 'resume',
        label: t('ms.resume'),
        icon: 'material-symbols:play-arrow-rounded',
        run: async () => {
          await runBackendAction(c, 'resume');
          return t('ms.resumed');
        },
      },
    ],
  };
}
