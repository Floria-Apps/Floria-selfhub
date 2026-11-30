import { fmtAgo, fmtNumber } from '../lib/format';
import { t } from '../lib/i18n';
import type { DetailItem, ServiceSnapshot } from './types';

import type { NavidromeSnapshot as NavidromeSnapshotDto } from '../types/generated/NavidromeSnapshot';
import type { NavidromeItem as NavidromeItemDto } from '../types/generated/NavidromeItem';

function mapNowPlaying(item: NavidromeItemDto): DetailItem {
  const rating = item.userRating;

  return {
    id: item.id,
    title: item.title,
    subtitle: `${item.artist ?? ''} - ${item.album ?? ''}`,
    trailing: item.username ?? '',
    status: 'up',
    imageUrl: item.imageUrl ?? undefined,
    favorite: item.starred,
    rating: rating ? Math.max(1, Math.min(5, Number(rating) || 1)) : undefined,
    meta: {},
  };
}

function mapRecentAlbum(item: NavidromeItemDto): DetailItem {
  return {
    id: item.id,
    title: item.title,
    subtitle:
      [item.artist, item.originalYear != null ? item.originalYear : item.year, item.genre]
        .filter(Boolean)
        .join(' · ') || undefined,
    status: 'idle',
    imageUrl: item.imageUrl ?? undefined,
    meta: {},
  };
}

export function mapNavidromeSnapshot(data: NavidromeSnapshotDto): ServiceSnapshot {
  const nowPlaying = data.nowPlaying.map(mapNowPlaying);
  const recentAlbums = data.recentAlbums.map(mapRecentAlbum);
  const lastScanTime = Date.parse(data.lastScan ?? '');
  const lastScan =
    Number.isFinite(lastScanTime) && lastScanTime > Date.UTC(2000, 0, 1)
      ? fmtAgo(lastScanTime)
      : undefined;
  const itemsTitle =
    nowPlaying.length || recentAlbums.length === 0 ? t('nd.playing') : t('nd.recent');

  // Agregados: preferir valor do DTO (Rust) quando disponível.
  const totalPlayCount =
    data.totalPlayCount ??
    data.nowPlaying.reduce((sum: number, item) => sum + (item.playCount ?? 0), 0);
  const totalDuration =
    data.totalDuration ??
    data.nowPlaying.reduce((sum: number, item) => sum + (item.duration ?? 0), 0);
  const avgPlayCount =
    totalPlayCount > 0 && nowPlaying.length > 0
      ? (totalPlayCount / nowPlaying.length).toFixed(1)
      : '-';

  return {
    health: 'ok',
    stats: [
      {
        label: t('nd.playing'),
        value: String(nowPlaying.length),
        icon: 'material-symbols:headphones-rounded',
        tone: 'primary',
      },
      {
        label: t('nd.tracks'),
        value: fmtNumber(data.songCount ?? 0),
        icon: 'material-symbols:library-music-rounded',
        tone: 'secondary',
      },
      {
        label: t('nd.scan'),
        value: data.scanning ? t('nd.scanning') : t('nd.idle'),
        icon: 'material-symbols:radar-rounded',
        tone: 'tertiary',
        hint: lastScan ? t('nd.lastScan', { ago: lastScan }) : undefined,
      },
      {
        label: t('nd.totalPlays'),
        value: fmtNumber(totalPlayCount),
        icon: 'material-symbols:play-circle-rounded',
        tone: 'neutral',
        hint: t('nd.avgPlays', { avg: avgPlayCount }),
      },
      {
        label: t('nd.totalDuration'),
        value: fmtNumber(totalDuration),
        icon: 'material-symbols:timer-rounded',
        tone: 'neutral',
      },
      {
        label: t('common.version'),
        value: data.serverVersion ?? '-',
        icon: 'material-symbols:info-rounded',
        tone: 'neutral',
      },
    ],
    itemsTitle,
    emptyText: t('nd.empty'),
    items: nowPlaying.length ? nowPlaying : recentAlbums,
  };
}
