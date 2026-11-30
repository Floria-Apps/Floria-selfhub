import { afterEach, describe, expect, it, vi } from 'vitest';
import { arr } from '../arr';
import { fetchBackendSnapshot } from '../backend';
import { META, SERVICE_TYPES } from '../registry';
import type { ServiceConfig, ServiceType } from '../types';

vi.mock('../backend', () => ({
  fetchBackendSnapshot: vi.fn(),
  runBackendAction: vi.fn(),
}));

const services: { type: ServiceType }[] = [
  { type: 'sonarr' },
  { type: 'radarr' },
  { type: 'lidarr' },
  { type: 'readarr' },
  { type: 'prowlarr' },
  { type: 'bazarr' },
];

afterEach(() => {
  vi.clearAllMocks();
});

describe('Arr service integrations', () => {
  it('registers each integration with API key configuration', () => {
    for (const { type } of services) {
      expect(SERVICE_TYPES).toContain(type);
      expect(META[type].fields).toContain('token');
    }
  });

  it.each(services)('maps the backend snapshot for $type', async ({ type }) => {
    vi.mocked(fetchBackendSnapshot).mockResolvedValue({
      health: 'warn',
      stats: [
        { label: 'arr.version', value: '1.2.3', hint: null, icon: null, tone: null },
        { label: 'arr.health', value: '1', hint: null, icon: null, tone: 'warn' },
      ],
      itemsTitle: 'arr.issues',
      emptyText: 'arr.empty',
      items: [{ id: 'issue-1', title: 'Health warning', subtitle: null, status: 'warn' }],
      actions: [],
    });

    const config: ServiceConfig = {
      id: type,
      type,
      name: type,
      baseUrl: 'http://localhost:8989',
      token: 'test-api-key',
    };
    const result = await arr(config).snapshot();

    expect(fetchBackendSnapshot).toHaveBeenCalledWith(config);
    expect(result.health).toBe('warn');
    expect(result.stats[0].value).toBe('1.2.3');
    expect(result.items[0].title).toBe('Health warning');
    expect(result.items[0].status).toBe('warn');
  });

  it('falls back to ok when the backend reports an unknown health value', async () => {
    vi.mocked(fetchBackendSnapshot).mockResolvedValue({
      health: 'unknown',
      stats: [],
      itemsTitle: 'arr.issues',
      emptyText: 'arr.empty',
      items: [],
      actions: [],
    });

    const config: ServiceConfig = {
      id: 'sonarr',
      type: 'sonarr',
      name: 'Sonarr',
      baseUrl: 'http://localhost:8989',
      token: 'test-api-key',
    };

    await expect(arr(config).snapshot()).resolves.toMatchObject({ health: 'ok' });
  });
});
