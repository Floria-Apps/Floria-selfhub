import { invoke } from '@tauri-apps/api/core';
import { isPermissionGranted, sendNotification } from '@tauri-apps/plugin-notification';
import { t } from '@/lib/i18n';
import { isTauri } from '@/lib/transport';
import { META } from '@/services/registry';
import type { ServiceConfig } from '@/services/types';
import { useUi } from './ui';

const ALERT_REPEAT_WINDOW_MS = 15 * 60 * 1000;
const lastNotificationAt = new Map<string, number>();

export async function notifySnapshotStatus(config: ServiceConfig, healthy: boolean): Promise<void> {
  const ui = useUi.getState();
  if (!isTauri() || !ui.notificationsEnabled || config.alertsEnabled === false) return;

  const key = `${config.id}:${healthy ? 'recovered' : 'issue'}`;
  try {
    if (!(await isPermissionGranted())) {
      useUi.setState({ notificationsEnabled: false });
      ui.showToast(t('notification.permissionDenied'), 'error');
      return;
    }
    const now = Date.now();
    const previousNotificationAt = lastNotificationAt.get(key);
    if (
      previousNotificationAt !== undefined &&
      now - previousNotificationAt < ALERT_REPEAT_WINDOW_MS
    )
      return;
    lastNotificationAt.set(key, now);

    let icon: string | undefined;
    const logo = META[config.type]?.logo;
    if (logo) {
      try {
        icon = await invoke<string>('cache_service_icon', {
          serviceType: config.type,
          logoUrl: logo,
        });
      } catch {
        icon = undefined;
      }
    }

    await sendNotification({
      title: t('notification.title'),
      body: t(healthy ? 'notification.recovered' : 'notification.issue', {
        name: config.name,
      }),
      ...(icon ? { icon } : {}),
    });
  } catch {
    lastNotificationAt.delete(key);
    console.error('Failed to send the status notification');
    ui.showToast(t('notification.failed'), 'error');
  }
}
