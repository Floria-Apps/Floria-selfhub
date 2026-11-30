import { fetchBackendSnapshot, runBackendAction } from './backend';
import { t } from '../lib/i18n';
import type { Health, ServiceAdapter, ServiceConfig, ServiceSnapshot, Tone } from './types';
import type { PiHoleSnapshot } from '../types/generated/PiHoleSnapshot';

export function pihole(c: ServiceConfig): ServiceAdapter {
  return {
    async snapshot(): Promise<ServiceSnapshot> {
      const data = (await fetchBackendSnapshot(c)) as PiHoleSnapshot;
      return {
        health: (data.health === 'ok' || data.health === 'warn' || data.health === 'bad'
          ? data.health
          : 'ok') as Health,
        stats: data.stats.map((s) => ({
          label: s.label,
          value: s.value,
          icon: s.icon,
          tone: s.tone as Tone | undefined,
        })),
        itemsTitle: data.itemsTitle,
        emptyText: data.emptyText,
        items: data.items.map((i) => ({
          id: i.id,
          title: i.title,
          trailing: i.trailing,
          icon: i.icon,
        })),
      };
    },
    actions: [
      {
        id: 'pause',
        label: t('ph.pause'),
        icon: 'material-symbols:pause-circle-rounded',
        run: async () => {
          await runBackendAction(c, 'pause');
          return t('ph.paused');
        },
      },
      {
        id: 'resume',
        label: t('ph.resume'),
        icon: 'material-symbols:shield-rounded',
        run: async () => {
          await runBackendAction(c, 'resume');
          return t('ph.resumed');
        },
      },
    ],
  };
}
