import { fetchBackendSnapshot, runBackendAction } from './backend';
import { mapCupSnapshot } from './cup-map';
import { t } from '../lib/i18n';
import type { ServiceAdapter, ServiceConfig } from './types';
import type { CupSnapshot as CupSnapshotDto } from '../types/generated/CupSnapshot';

export function cup(c: ServiceConfig): ServiceAdapter {
  return {
    async snapshot() {
      const data = (await fetchBackendSnapshot(c)) as CupSnapshotDto;
      return mapCupSnapshot(data);
    },
    actions: [
      {
        id: 'refresh',
        label: t('upd.checkNow'),
        icon: 'material-symbols:refresh-rounded',
        run: async () => {
          await runBackendAction(c, 'refresh');
          return t('upd.checkDone');
        },
      },
    ],
  };
}
