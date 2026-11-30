import { fmtAgo, fmtNumber } from '../lib/format';
import { t } from '../lib/i18n';
import type { DetailItem, ItemStatus, ServiceSnapshot } from './types';

import type { CupSnapshot as CupSnapshotDto } from '../types/generated/CupSnapshot';
import type { CupItem as CupItemDto } from '../types/generated/CupItem';

function mapCupItem(item: CupItemDto): DetailItem {
  const parts: string[] = [];
  if (item.server) parts.push(item.server);

  let trailing: string | undefined;
  if (item.status === 'warn') {
    if (item.isDigestUpdate) {
      parts.push(t('upd.digest'));
      trailing = t('upd.digestShort');
    } else {
      parts.push(
        item.from && item.to
          ? t('upd.fromTo', { from: item.from, to: item.to })
          : item.to
            ? t('upd.newVersion', { to: item.to })
            : t('upd.availableOne')
      );
      if (item.kind === 'major' || item.kind === 'minor' || item.kind === 'patch') {
        trailing = t(`upd.${item.kind}`);
      }
    }
  } else if (item.status === 'idle') {
    parts.push(item.error ?? t('upd.cantCheck'));
  }

  if (item.notInUse) parts.push(t('upd.notInUse'));

  return {
    id: item.id,
    title: item.title,
    subtitle: parts.length ? parts.join(' · ') : undefined,
    trailing,
    // Rust só emite "warn" | "idle" | "up" (ver cup.rs::item_status)
    status: item.status as ItemStatus,
    meta: {},
  };
}

export function mapCupSnapshot(data: CupSnapshotDto): ServiceSnapshot {
  const checked = data.lastUpdated ? fmtAgo(data.lastUpdated) : undefined;

  const breakdown = [
    data.majorUpdates > 0 ? `${data.majorUpdates} ${t('upd.major')}` : '',
    data.minorUpdates > 0 ? `${data.minorUpdates} ${t('upd.minor')}` : '',
    data.patchUpdates > 0 ? `${data.patchUpdates} ${t('upd.patch')}` : '',
    data.digestUpdates > 0 ? `${data.digestUpdates} ${t('upd.digest')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return {
    // Rust hardcode "ok"; erro de conexão já vira exceção no transporte
    health: 'ok',
    stats: [
      {
        label: t('upd.monitoredImages'),
        value: fmtNumber(data.monitored),
        icon: 'material-symbols:local-cafe-rounded',
        tone: 'primary',
        hint: checked ? t('upd.checked', { ago: checked }) : undefined,
      },
      {
        label: t('upd.available'),
        value: fmtNumber(data.updatesAvailable),
        icon: 'material-symbols:system-update-alt-rounded',
        tone: data.updatesAvailable > 0 ? 'tertiary' : 'neutral',
        hint: breakdown || undefined,
      },
      {
        label: t('upd.upToDate'),
        value: fmtNumber(data.upToDate),
        icon: 'material-symbols:check-circle-rounded',
        tone: 'secondary',
      },
      {
        label: t('upd.unknown'),
        value: fmtNumber(data.unknown),
        icon: 'material-symbols:help-rounded',
        tone: 'neutral',
      },
    ],
    itemsTitle: t('upd.images'),
    emptyText: t('cup.empty'),
    items: data.items.map(mapCupItem),
  };
}
