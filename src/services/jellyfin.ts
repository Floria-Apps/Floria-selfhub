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
import type { JellyfinSnapshot } from '../types/generated/JellyfinSnapshot';

export function jellyfin(c: ServiceConfig): ServiceAdapter {
  return {
    actions: [
      {
        id: 'refresh',
        label: t('jf.refresh'),
        icon: 'material-symbols:sync-rounded',
        run: async () => {
          await runBackendAction(c, 'refresh');
          return t('jf.refreshed');
        },
      },
    ],
    async snapshot(): Promise<ServiceSnapshot> {
      const data = (await fetchBackendSnapshot(c)) as JellyfinSnapshot;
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
          subtitle: i.subtitle,
          trailing: i.trailing,
          status: i.status as ItemStatus | undefined,
          progress: i.progress ?? undefined,
        })),
      };
    },
  };
}
