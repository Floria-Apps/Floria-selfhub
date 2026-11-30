import { invoke } from '@tauri-apps/api/core';
import { isTauri } from './transport';
import { usesSystemCredentialStore, t } from './i18n';
import type { ServiceConfig } from '../services/types';
// (legacy store read is now done via the Rust command `legacy_store_get`)

// No Tauri, dados do app ficam no SQLite e credenciais compatíveis ficam no chaveiro do SO.
// O fallback web continua usando localStorage, que não criptografa os dados.
interface ServiceCredentials {
  token?: string;
  username?: string;
  password?: string;
}

const credentialCache = new Map<string, string>();
let credentialQueue: Promise<void> = Promise.resolve();
let storageErrorReporter: ((error: Error) => void) | undefined;

export function setStorageErrorReporter(reporter: (error: Error) => void) {
  storageErrorReporter = reporter;
}

function credentialsOf(service: Partial<ServiceConfig>): ServiceCredentials {
  return {
    ...(service.token ? { token: service.token } : {}),
    ...(service.username ? { username: service.username } : {}),
    ...(service.password ? { password: service.password } : {}),
  };
}

function withoutCredentials(service: ServiceConfig): Omit<ServiceConfig, keyof ServiceCredentials> {
  const { token, username, password, ...config } = service;
  void token;
  void username;
  void password;
  return config;
}

function cacheCredentials(serviceId: string, credentials: ServiceCredentials) {
  credentialCache.set(serviceId, JSON.stringify(credentials));
}

function withoutCredentialsInList(raw: unknown): unknown {
  if (!Array.isArray(raw)) return raw;
  return raw.map((value) => {
    if (!value || typeof value !== 'object' || typeof (value as { id?: unknown }).id !== 'string')
      return value;
    return withoutCredentials(value as ServiceConfig);
  });
}

async function writeDatabaseValue(key: string, value: unknown): Promise<void> {
  await invoke('db_set', { key, value: JSON.stringify(value) });
}

async function loadDesktopServices(raw: unknown) {
  if (!Array.isArray(raw)) return { services: raw, migrated: false };
  let migrated = false;
  const services: unknown[] = [];

  for (const value of raw) {
    if (!value || typeof value !== 'object' || typeof value.id !== 'string') {
      services.push(value);
      continue;
    }

    const service = value as ServiceConfig;
    const legacyCredentials = credentialsOf(service);
    let credentials: ServiceCredentials;

    if (Object.keys(legacyCredentials).length) {
      await invoke('set_service_credentials', {
        serviceId: service.id,
        credentials: legacyCredentials,
      });
      credentials = legacyCredentials;
      migrated = true;
    } else {
      credentials =
        (await invoke<ServiceCredentials | null>('get_service_credentials', {
          serviceId: service.id,
        })) ?? {};
    }

    cacheCredentials(service.id, credentials);
    services.push({ ...withoutCredentials(service), ...credentials });
  }

  return { services, migrated };
}

async function saveDesktopServices(raw: unknown) {
  const operation = credentialQueue.then(async () => {
    if (!Array.isArray(raw)) {
      await writeDatabaseValue('services', raw);
      return;
    }

    const services = raw as ServiceConfig[];
    const currentIds = new Set<string>();
    for (const service of services) {
      if (!service || typeof service.id !== 'string') continue;
      currentIds.add(service.id);
      const credentials = credentialsOf(service);
      const serialized = JSON.stringify(credentials);
      if (credentialCache.get(service.id) === serialized) continue;

      await invoke('set_service_credentials', {
        serviceId: service.id,
        credentials,
      });
      credentialCache.set(service.id, serialized);
    }

    for (const serviceId of credentialCache.keys()) {
      if (currentIds.has(serviceId)) continue;
      await invoke('delete_service_credentials', { serviceId });
      credentialCache.delete(serviceId);
    }

    await writeDatabaseValue('services', withoutCredentialsInList(services));
  });

  credentialQueue = operation.catch(() => undefined);
  await operation;
}

export async function getItem<T>(key: string, fallback: T): Promise<T> {
  try {
    if (isTauri()) {
      const stored = await invoke<string | null>('db_get', { key });
      if (stored !== null) {
        let value: unknown;
        try {
          value = JSON.parse(stored);
        } catch (parseError) {
          console.error(`Falha ao interpretar ${key}:`, parseError, stored?.slice(0, 120));
          return fallback;
        }
        if (key === 'services' && usesSystemCredentialStore()) {
          const loaded = await loadDesktopServices(value);
          if (loaded.migrated) await writeDatabaseValue(key, withoutCredentialsInList(value));
          return loaded.services as T;
        }
        return (value ?? fallback) as T;
      }

      const legacyRaw = await invoke<string | null>('legacy_store_get', { key });
      if (legacyRaw == null) return fallback;
      let legacyValue: unknown;
      try {
        legacyValue = JSON.parse(legacyRaw);
      } catch (parseError) {
        console.error(`Falha ao interpretar legado ${key}:`, parseError, legacyRaw?.slice(0, 120));
        return fallback;
      }
      if (key === 'services' && usesSystemCredentialStore()) {
        const loaded = await loadDesktopServices(legacyValue);
        const sanitized = withoutCredentialsInList(legacyValue);
        await writeDatabaseValue(key, sanitized);
        return loaded.services as T;
      }

      await writeDatabaseValue(key, legacyValue);
      return legacyValue as T;
    }
    const raw = localStorage.getItem(`selfhub:${key}`);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch (parseError) {
      console.error(`Falha ao interpretar localStorage ${key}:`, parseError, raw.slice(0, 120));
      return fallback;
    }
  } catch (error) {
    console.error(`Falha ao carregar ${key}:`, error);
    throw new Error(t('err.storageRead'), { cause: error });
  }
}

export async function setItem(key: string, value: unknown): Promise<void> {
  try {
    if (isTauri()) {
      if (key === 'services' && usesSystemCredentialStore()) {
        await saveDesktopServices(value);
      } else {
        await writeDatabaseValue(key, value);
      }
    } else {
      localStorage.setItem(`selfhub:${key}`, JSON.stringify(value));
    }
  } catch {
    console.error('Falha ao salvar', key);
    storageErrorReporter?.(new Error(t('err.storageWrite')));
  }
}
