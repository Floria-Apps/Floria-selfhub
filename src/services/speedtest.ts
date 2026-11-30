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
import type { SpeedtestSnapshot } from '../types/generated/SpeedtestSnapshot';
import type { SpeedtestStat } from '../types/generated/SpeedtestStat';
import type { SpeedtestItem } from '../types/generated/SpeedtestItem';

const nullToUndef = <T>(v: T | null | undefined): T | undefined => (v === null ? undefined : v);

export function speedtest(c: ServiceConfig): ServiceAdapter {
  return {
    async snapshot(): Promise<ServiceSnapshot> {
      const data = (await fetchBackendSnapshot(c)) as SpeedtestSnapshot;
      return {
        health: (data.health === 'ok' || data.health === 'warn' || data.health === 'bad'
          ? data.health
          : 'ok') as Health,
        stats: data.stats.map((s: SpeedtestStat) => ({
          label: t(s.label),
          value: s.value,
          hint: nullToUndef(s.hint),
          icon: nullToUndef(s.icon),
          tone: s.tone as Tone | undefined,
        })),
        itemsTitle: t(data.itemsTitle),
        emptyText: t(data.emptyText),
        items: data.items.map((i: SpeedtestItem) => ({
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
        id: 'run',
        label: t('st.run'),
        icon: 'material-symbols:play-arrow-rounded',
        run: async () => {
          await runBackendAction(c, 'run');
          return t('st.started');
        },
      },
    ],
  };
}
