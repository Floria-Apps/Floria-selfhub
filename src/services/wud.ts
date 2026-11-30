import { fetchBackendSnapshot, runBackendAction } from './backend';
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
import type { WudSnapshot } from '../types/generated/WudSnapshot';

function translateSubtitle(raw: string): string {
  if (raw.includes('|')) {
    const [key, ...params] = raw.split('|');
    if (key === 'upd.fromTo') return t('upd.fromTo', { from: params[0], to: params[1] });
    if (key === 'upd.newVersion') return t('upd.newVersion', { to: params[0] });
  }
  return t(raw);
}

export function wud(c: ServiceConfig): ServiceAdapter {
  return {
    async snapshot(): Promise<ServiceSnapshot> {
      const data = (await fetchBackendSnapshot(c)) as WudSnapshot;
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
        items: data.items.map((i): DetailItem => ({
          id: i.id,
          title: i.title,
          subtitle: i.subtitle ? translateSubtitle(i.subtitle) : undefined,
          trailing: i.trailing ?? undefined,
          status: i.status as ItemStatus | undefined,
        })),
      };
    },
    actions: [
      {
        id: 'watch',
        label: t('upd.checkNow'),
        icon: 'material-symbols:refresh-rounded',
        run: async () => {
          await runBackendAction(c, 'watch');
          return t('upd.checkDone');
        },
      },
    ],
  };
}
