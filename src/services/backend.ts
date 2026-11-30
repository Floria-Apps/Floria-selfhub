import { invoke } from '@tauri-apps/api/core';
import { apiFetch, getTransportMode } from '../lib/transport';
import { API_ROUTES } from '../lib/api-contract';
import type { ServiceConfig } from './types';
import { mapBackendError } from '../lib/backend-error';

export async function fetchBackendSnapshot(config: ServiceConfig): Promise<unknown> {
  try {
    if (getTransportMode() === 'tauri') {
      return await invoke('service_snapshot', {
        id: config.id,
        serviceType: config.type,
        baseUrl: config.baseUrl,
        insecure: config.insecure ?? false,
        slug: config.slug ?? null,
      });
    } else {
      const res = await apiFetch(API_ROUTES.snapshot(config.id));
      return await res.json();
    }
  } catch (error) {
    throw mapBackendError(error);
  }
}

export async function runBackendAction(config: ServiceConfig, actionId: string): Promise<void> {
  try {
    if (getTransportMode() === 'tauri') {
      await invoke('service_action', {
        id: config.id,
        serviceType: config.type,
        actionId,
        baseUrl: config.baseUrl,
        insecure: config.insecure ?? false,
      });
    } else {
      await apiFetch(API_ROUTES.action(config.id, actionId), { method: 'POST' });
    }
  } catch (error) {
    throw mapBackendError(error);
  }
}
