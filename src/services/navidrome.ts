import { fetchBackendSnapshot, runBackendAction } from './backend';
import { mapNavidromeSnapshot } from './navidrome-map';
import { t } from '../lib/i18n';
import type { ServiceAdapter, ServiceConfig } from './types';
import type { NavidromeSnapshot as NavidromeSnapshotDto } from '../types/generated/NavidromeSnapshot';

export function navidrome(c: ServiceConfig): ServiceAdapter {
  return {
    async snapshot() {
      const data = (await fetchBackendSnapshot(c)) as NavidromeSnapshotDto;
      return mapNavidromeSnapshot(data);
    },
    actions: [
      {
        id: 'scan',
        label: t('nd.startScan'),
        icon: 'material-symbols:radar-rounded',
        run: async () => {
          await runBackendAction(c, 'scan');
          return t('nd.scanStarted');
        },
      },
    ],
  };
}
