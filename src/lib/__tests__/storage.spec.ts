import { beforeEach, describe, expect, it, vi } from 'vitest';

type Invocation = { command: string; args?: Record<string, unknown> };
const mocks = vi.hoisted(() => ({
  storedServices: [] as Record<string, unknown>[],
  legacyValues: {} as Record<string, unknown>,
  database: {} as Record<string, string>,
  credentials: {} as Record<string, Record<string, string>>,
  invocations: [] as Invocation[],
  failCredentialWrite: false,
}));

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async (command: string, args?: Record<string, unknown>) => {
    mocks.invocations.push({ command, args });
    const serviceId = String(args?.serviceId ?? '');
    const key = String(args?.key ?? '');

    if (command === 'db_get') return mocks.database[key] ?? null;
    if (command === 'db_set') {
      mocks.database[key] = String(args?.value);
      return;
    }
    if (command === 'get_service_credentials') return mocks.credentials[serviceId] ?? null;
    if (command === 'set_service_credentials') {
      if (mocks.failCredentialWrite) throw new Error('keyring unavailable');
      const value = args?.credentials as Record<string, string>;
      if (Object.keys(value).length) mocks.credentials[serviceId] = value;
      else delete mocks.credentials[serviceId];
    }
    if (command === 'delete_service_credentials') delete mocks.credentials[serviceId];
    if (command === 'legacy_store_get') {
      const value = key === 'services' ? mocks.storedServices : mocks.legacyValues[key];
      return value == null ? null : JSON.stringify(value);
    }
  }),
}));

vi.mock('../transport', () => ({ isTauri: () => true }));
vi.mock('../i18n', () => ({
  usesSystemCredentialStore: () => true,
  t: (key: string) => key,
}));
// (tauri-plugin-store no longer used; legacy reads go through `legacy_store_get`)

describe('Tauri storage', () => {
  beforeEach(async () => {
    mocks.storedServices = [];
    mocks.legacyValues = {};
    mocks.database = {};
    mocks.credentials = {};
    mocks.invocations = [];
    mocks.failCredentialWrite = false;
    vi.resetModules();
  });

  it('imports legacy app data into SQLite and reads it there afterward', async () => {
    mocks.legacyValues.prefs = { mode: 'dark' };

    const { getItem } = await import('../storage');
    const migrated = await getItem('prefs', {});
    mocks.legacyValues.prefs = { mode: 'light' };
    const reread = await getItem('prefs', {});

    expect(migrated).toEqual({ mode: 'dark' });
    expect(reread).toEqual({ mode: 'dark' });
    expect(mocks.database.prefs).toBe('{"mode":"dark"}');
  });

  it('migrates legacy credentials out of the config file and deletes them with the service', async () => {
    mocks.storedServices = [
      {
        id: 'service-1',
        type: 'sonarr',
        name: 'Sonarr',
        baseUrl: 'http://sonarr.local',
        token: 'secret-token',
        username: 'private-user',
        password: 'secret-password',
      },
    ];

    const { setItem } = await import('../storage');
    const services = await import('../storage').then((m) =>
      m.getItem<Array<Record<string, unknown>>>('services', [])
    );

    expect(services[0]).toMatchObject({
      token: 'secret-token',
      username: 'private-user',
      password: 'secret-password',
    });
    // Legacy file is no longer mutated; only the SQLite database is sanitized.
    expect(JSON.parse(mocks.database.services ?? '[]')[0]).not.toHaveProperty('token');
    expect(mocks.invocations).toContainEqual({
      command: 'set_service_credentials',
      args: {
        serviceId: 'service-1',
        credentials: {
          token: 'secret-token',
          username: 'private-user',
          password: 'secret-password',
        },
      },
    });

    await setItem('services', []);
    expect(mocks.invocations).toContainEqual({
      command: 'delete_service_credentials',
      args: { serviceId: 'service-1' },
    });
    expect(mocks.credentials['service-1']).toBeUndefined();
  });

  it('writes new credentials only to the keyring and restores them on next load', async () => {
    const { setItem } = await import('../storage');
    const service = {
      id: 'service-2',
      type: 'jellyfin',
      name: 'Jellyfin',
      baseUrl: 'http://jellyfin.local',
      token: 'new-secret',
    };

    await setItem('services', [service]);
    expect(mocks.storedServices).toHaveLength(0);
    expect(JSON.parse(mocks.database.services ?? '[]')[0]).not.toHaveProperty('token');
    expect(mocks.credentials['service-2']).toEqual({ token: 'new-secret' });

    vi.resetModules();
    const nextSession = await import('../storage');
    const loaded = await nextSession.getItem<Array<Record<string, unknown>>>('services', []);
    expect(loaded[0]).toMatchObject({ token: 'new-secret' });
  });

  it('keeps legacy credentials intact if the system keyring is unavailable', async () => {
    mocks.storedServices = [
      {
        id: 'service-3',
        type: 'sonarr',
        name: 'Sonarr',
        baseUrl: 'http://sonarr.local',
        token: 'legacy-secret',
      },
    ];
    mocks.failCredentialWrite = true;
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
      const { getItem } = await import('../storage');
      await expect(getItem('services', [])).rejects.toThrow('err.storageRead');
      expect(mocks.storedServices[0]).toHaveProperty('token', 'legacy-secret');
    } finally {
      log.mockRestore();
    }
  });
});
