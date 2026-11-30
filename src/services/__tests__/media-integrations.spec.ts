import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchBackendSnapshot } from '../backend';
import { immich } from '../immich';
import { jellyseerr } from '../jellyseerr';
import { qbittorrent } from '../qbittorrent';
import { kuma } from '../kuma';
import { createAdapter, META, SERVICE_TYPES } from '../registry';
import type { ServiceConfig } from '../types';

vi.mock('../backend', () => ({
  fetchBackendSnapshot: vi.fn(),
  runBackendAction: vi.fn(),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('media service integrations', () => {
  it('registers the new services with their expected credentials', () => {
    expect(SERVICE_TYPES).toEqual(expect.arrayContaining(['jellyseerr', 'qbittorrent', 'immich']));
    expect(META.jellyseerr.fields).toEqual(['token']);
    expect(META.immich.fields).toEqual(['token']);
    expect(META.qbittorrent.fields).toEqual(['username', 'password']);
    expect(META.kuma.fields).toEqual(['slug']);
  });

  it('maps Uptime Kuma monitor data from the backend snapshot', async () => {
    vi.mocked(fetchBackendSnapshot).mockResolvedValue({
      health: 'warn',
      stats: [
        { label: 'kuma.up', value: '2', hint: null, icon: null, tone: 'ok' },
        { label: 'kuma.down', value: '1', hint: null, icon: null, tone: 'bad' },
        { label: 'kuma.paused', value: '1', hint: null, icon: null, tone: 'neutral' },
      ],
      itemsTitle: 'kuma.monitors',
      emptyText: 'kuma.empty',
      items: [
        { id: '2', title: 'API', subtitle: null, trailing: null, status: 'down' },
        { id: '1', title: 'Web App', subtitle: null, trailing: null, status: 'up' },
      ],
      actions: [],
    });

    const config: ServiceConfig = {
      id: 'kuma',
      type: 'kuma',
      name: 'Uptime Kuma',
      baseUrl: 'http://localhost:3001',
      slug: 'test-slug',
    };
    const snapshot = await kuma(config).snapshot();

    expect(fetchBackendSnapshot).toHaveBeenCalledWith(config);
    expect(snapshot.health).toBe('warn');
    expect(snapshot.stats[0].value).toBe('2');
    expect(snapshot.stats[1].value).toBe('1');
    expect(snapshot.stats[2].value).toBe('1');
    expect(snapshot.items.length).toBe(2);
    expect(snapshot.items[0]).toMatchObject({
      title: 'API',
      status: 'down',
    });
    expect(snapshot.items[1]).toMatchObject({
      title: 'Web App',
      status: 'up',
    });
  });

  it('creates adapters through the lazy service registry', async () => {
    const adapter = await createAdapter({
      id: 'media-test',
      type: 'jellyseerr',
      name: 'Jellyseerr',
      baseUrl: 'http://localhost:5055',
      token: 'test-key',
    });

    expect(adapter.snapshot).toBeTypeOf('function');
  });

  it('maps Jellyseerr data from the backend snapshot', async () => {
    vi.mocked(fetchBackendSnapshot).mockResolvedValue({
      health: 'ok',
      stats: [
        { label: 'jellyseerr.requests', value: '1', hint: null, icon: null, tone: 'primary' },
        { label: 'jellyseerr.pending', value: '1', hint: null, icon: null, tone: 'tertiary' },
        { label: 'common.version', value: '2.0.0', hint: null, icon: null, tone: 'neutral' },
      ],
      itemsTitle: 'jellyseerr.recent',
      emptyText: 'jellyseerr.empty',
      items: [
        {
          id: '21',
          title: 'Example Movie',
          subtitle: 'jellyseerr.type.movie · jellyseerr.status.pending · Alex',
          trailing: '2026-10-31T12:00:00Z',
          status: 'warn',
        },
      ],
      actions: [],
    });

    const config: ServiceConfig = {
      id: 'jellyseerr',
      type: 'jellyseerr',
      name: 'Jellyseerr',
      baseUrl: 'http://localhost:5055',
      token: 'test-key',
    };
    const snapshot = await jellyseerr(config).snapshot();

    expect(fetchBackendSnapshot).toHaveBeenCalledWith(config);
    expect(snapshot.stats[1].value).toBe('1');
    expect(snapshot.items[0]).toMatchObject({
      title: 'Example Movie',
      status: 'warn',
    });
  });

  it('maps Immich data from the backend snapshot', async () => {
    vi.mocked(fetchBackendSnapshot).mockResolvedValue({
      health: 'ok',
      stats: [
        { label: 'common.version', value: '1.9.0', hint: null, icon: null, tone: 'primary' },
        { label: 'immich.photos', value: '120', hint: null, icon: null, tone: 'secondary' },
        { label: 'immich.videos', value: '24', hint: null, icon: null, tone: 'tertiary' },
        { label: 'immich.users', value: '1', hint: null, icon: null, tone: 'neutral' },
      ],
      itemsTitle: 'immich.library',
      emptyText: 'immich.noUsers',
      items: [{ id: 'user-1', title: 'Alex', subtitle: 'immich.userLibrary', status: 'idle' }],
      actions: [],
    });

    const config: ServiceConfig = {
      id: 'immich',
      type: 'immich',
      name: 'Immich',
      baseUrl: 'http://localhost:2283',
      token: 'admin-key',
    };
    const snapshot = await immich(config).snapshot();

    expect(fetchBackendSnapshot).toHaveBeenCalledWith(config);
    expect(snapshot.stats.map((stat) => stat.value)).toEqual(['1.9.0', '120', '24', '1']);
    expect(snapshot.items[0]?.title).toBe('Alex');
  });

  it('maps qBittorrent data from the backend snapshot', async () => {
    vi.mocked(fetchBackendSnapshot).mockResolvedValue({
      health: 'ok',
      stats: [
        { label: 'qbit.torrents', value: '1', hint: null, icon: null, tone: 'primary' },
        { label: 'qbit.active', value: '1', hint: null, icon: null, tone: 'secondary' },
        {
          label: 'qbit.downloadSpeed',
          value: '1.50 MB/s',
          hint: null,
          icon: null,
          tone: 'tertiary',
        },
        { label: 'qbit.uploadSpeed', value: '0.00 MB/s', hint: null, icon: null, tone: 'neutral' },
      ],
      itemsTitle: 'qbit.torrents',
      emptyText: 'qbit.empty',
      items: [
        {
          id: 'torrent-1',
          title: 'Example Download',
          subtitle: 'downloading',
          trailing: '50.0%',
          status: 'up',
          progress: 0.5,
        },
      ],
      actions: [],
    });

    const config: ServiceConfig = {
      id: 'qbittorrent',
      type: 'qbittorrent',
      name: 'qBittorrent',
      baseUrl: 'http://localhost:8080',
      username: 'admin',
      password: 'secret',
    };
    const snapshot = await qbittorrent(config).snapshot();

    expect(fetchBackendSnapshot).toHaveBeenCalledWith(config);
    expect(snapshot.health).toBe('ok');
    expect(snapshot.stats[1].value).toBe('1');
    expect(snapshot.items[0]).toMatchObject({
      title: 'Example Download',
      status: 'up',
      progress: 0.5,
    });
  });
});
