import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useServices } from '../services';

const saved = vi.hoisted(() => ({
  services: [] as unknown[],
  groups: [] as unknown[],
}));

vi.mock('../../lib/storage', () => ({
  getItem: vi.fn(async (key: string, fallback: unknown) => {
    if (key === 'services') return saved.services;
    if (key === 'serviceGroups') return saved.groups;
    return fallback;
  }),
  setItem: vi.fn(async () => undefined),
}));

describe('service organization', () => {
  beforeEach(() => {
    const previous = useServices.getState();
    previous.list.forEach((service) => previous.remove(service.id));
    useServices.getState().groups.forEach((group) => useServices.getState().removeGroup(group));
    useServices.setState({ list: [], groups: [], ready: false });
    saved.services = [];
    saved.groups = [];
  });

  it('creates, reorders, and removes only empty groups', () => {
    const services = useServices.getState();
    expect(services.createGroup('Mídia')).toBe(true);
    expect(services.createGroup('mídia')).toBe(false);
    expect(services.createGroup('Rede')).toBe(true);

    services.moveGroup('Rede', -1);
    expect(useServices.getState().groups).toEqual(['Rede', 'Mídia']);
    expect(services.removeGroup('Rede')).toBe(true);
    expect(useServices.getState().groups).toEqual(['Mídia']);
  });

  it('keeps global ordering and moves Home cards within their category', async () => {
    const services = useServices.getState();
    const first = await services.add({
      type: 'cup',
      name: 'A',
      baseUrl: 'http://a',
      group: 'Mídia',
    });
    const other = await services.add({
      type: 'cup',
      name: 'B',
      baseUrl: 'http://b',
      group: 'Rede',
    });
    const second = await services.add({
      type: 'cup',
      name: 'C',
      baseUrl: 'http://c',
      group: 'Mídia',
    });

    services.moveWithinGroup(second.id, -1);
    expect(useServices.getState().list.map((service) => service.id)).toEqual([
      second.id,
      first.id,
      other.id,
    ]);

    services.moveBefore(other.id, first.id);
    expect(useServices.getState().list.map((service) => service.id)).toEqual([
      second.id,
      other.id,
      first.id,
    ]);
    expect(services.removeGroup('Mídia')).toBe(false);
  });

  it('assigns new services to default categories while respecting custom groups', async () => {
    const services = useServices.getState();
    const sonarr = await services.add({
      type: 'sonarr',
      name: 'Sonarr',
      baseUrl: 'http://sonarr',
    });
    const radarr = await services.add({
      type: 'radarr',
      name: 'Radarr',
      baseUrl: 'http://radarr',
    });
    const jellyfin = await services.add({
      type: 'jellyfin',
      name: 'Jellyfin',
      baseUrl: 'http://jellyfin',
      token: 'token',
    });
    const custom = await services.add({
      type: 'sonarr',
      name: 'Custom Sonarr',
      baseUrl: 'http://custom-sonarr',
      group: 'Personalizado',
    });
    const jellyseerr = await services.add({
      type: 'jellyseerr',
      name: 'Jellyseerr',
      baseUrl: 'http://jellyseerr',
      token: 'token',
    });
    const immich = await services.add({
      type: 'immich',
      name: 'Immich',
      baseUrl: 'http://immich',
      token: 'token',
    });
    const qbittorrent = await services.add({
      type: 'qbittorrent',
      name: 'qBittorrent',
      baseUrl: 'http://qbittorrent',
      username: 'user',
      password: 'pass',
    });

    expect(sonarr.group).toBe('*arr');
    expect(radarr.group).toBe('*arr');
    expect(jellyfin.group).toBe('Mídia');
    expect(custom.group).toBe('Personalizado');
    expect(jellyseerr.group).toBe('Mídia');
    expect(immich.group).toBe('Mídia');
    expect(qbittorrent.group).toBe('Mídia');
    expect(useServices.getState().groups).toEqual(['*arr', 'Mídia', 'Personalizado']);
  });

  it('moves existing ungrouped services into their default categories', async () => {
    saved.groups = ['Personalizado'];
    saved.services = [
      { id: 'sonarr', type: 'sonarr', name: 'Sonarr', baseUrl: 'http://sonarr' },
      { id: 'jellyfin', type: 'jellyfin', name: 'Jellyfin', baseUrl: 'http://jellyfin' },
      { id: 'cup', type: 'cup', name: 'Cup', baseUrl: 'http://cup' },
    ];

    const services = useServices.getState();
    await services.load();

    expect(useServices.getState().list.map((service) => service.group)).toEqual([
      '*arr',
      'Mídia',
      'Docker',
    ]);
    expect(useServices.getState().groups).toEqual(['Personalizado', '*arr', 'Mídia', 'Docker']);
  });

  it('persists monitoring pause across service edits and organization changes', async () => {
    const services = useServices.getState();
    const service = await services.add({
      type: 'cup',
      name: 'Cup',
      baseUrl: 'http://cup',
    });

    await services.setMonitoringPaused(service.id, true);
    await services.updateOrganization(service.id, {
      favorite: true,
      group: 'Infra',
    });
    await services.update(service.id, {
      type: 'cup',
      name: 'Cup edited',
      baseUrl: 'http://cup',
    });

    expect(services.get(service.id)).toMatchObject({
      favorite: true,
      group: 'Infra',
      monitoringPaused: true,
    });
  });

  it('updates and clears a service instance nickname', async () => {
    const services = useServices.getState();
    const service = await services.add({
      type: 'navidrome',
      name: 'Navidrome',
      baseUrl: 'http://music',
    });

    await services.updateAlias(service.id, ' Debian ');
    expect(services.get(service.id)?.alias).toBe('Debian');

    await services.updateAlias(service.id, ' ');
    expect(services.get(service.id)?.alias).toBeUndefined();
  });
});
