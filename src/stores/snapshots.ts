import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';
import { isPermissionGranted, sendNotification } from '@tauri-apps/plugin-notification';
import { META } from '../services/registry';
import { queryClient, snapshotQueryKey } from '../lib/query';
import { t } from '../lib/i18n';
import { isServerMode, isTauri } from '../lib/transport';
import { healthFor } from '../lib/server-client';
import { getItem, setItem } from '../lib/storage';
import { useServices } from './services';
import { useUi } from './ui';
import type { SnapshotState } from '../hooks/snapshot-cache';
import {
  HISTORY_SAMPLE_INTERVAL,
  historyRetentionMs,
  makeHistorySample,
  type HistorySample,
} from '../lib/history';
import { loadHistory } from '../hooks/snapshot-cache';
import type {
  ServiceAction,
  ServiceAdapter,
  ServiceConfig,
  ServiceSnapshot,
} from '../services/types';

export type { SnapshotState };

interface SnapshotsStoreState {
  history: Record<string, HistorySample[]>;
  lastStates: Record<string, { health: 'ok' | 'warn' | 'bad'; error?: string; updatedAt: number }>;
  snapshots: Record<string, ServiceSnapshot>;
  busyActions: Record<string, boolean>;
  stateOf: (id: string | null | undefined) => SnapshotState | undefined;
  historyOf: (id: string | null | undefined) => HistorySample[];
  loadActions: (id: string) => Promise<void>;
  snapshotFor: (config: ServiceConfig) => Promise<ServiceSnapshot>;
  refresh: (id: string) => Promise<void>;
  actionsFor: (id: string) => ServiceAction[];
  runAction: (serviceId: string, action: ServiceAction) => Promise<void>;
  start: () => Promise<void>;
  stop: () => void;
}

export const useSnapshots = create<SnapshotsStoreState>((set, get) => {
  let started = false;
  let startGeneration = 0;
  let historyTimer: ReturnType<typeof setTimeout> | undefined;
  let healthTimer: ReturnType<typeof setTimeout> | undefined;
  let lastStateTimer: ReturnType<typeof setTimeout> | undefined;
  let snapshotTimer: ReturnType<typeof setTimeout> | undefined;
  const healthyById = new Map<string, boolean>();

  const stateOf = (id: string | null | undefined): SnapshotState | undefined => {
    if (!id) return undefined;
    const query = queryClient.getQueryState(snapshotQueryKey(id));
    if (!query) return undefined;
    const isFetching = queryClient.isFetching({ queryKey: snapshotQueryKey(id) });
    return {
      loading: isFetching > 0,
      error: query.error ? (query.error as Error).message : undefined,
      data: query.data as ServiceSnapshot | undefined,
      updatedAt: query.dataUpdatedAt,
    };
  };

  const historyOf = (id: string | null | undefined): HistorySample[] =>
    id ? (get().history[id] ?? []) : [];

  const adapterCache = new Map<string, { config: ServiceConfig; adapter: ServiceAdapter }>();

  async function adapterFor(config: ServiceConfig) {
    const cached = adapterCache.get(config.id);
    if (cached?.config === config) return cached.adapter;

    const adapter = await import('../services/registry').then((m) => m.createAdapter(config));
    if (useServices.getState().get(config.id) === config) {
      adapterCache.set(config.id, { config, adapter });
    }
    return adapter;
  }

  function persistHistory() {
    if (isServerMode()) return;
    clearTimeout(historyTimer);
    historyTimer = setTimeout(() => {
      void setItem('history', JSON.parse(JSON.stringify(get().history)));
    }, 250);
  }

  function recordSample(id: string, snapshot: ServiceSnapshot | undefined, failed = false) {
    if (isServerMode()) return; // Server handles history persistence
    const sample = makeHistorySample(snapshot, Date.now(), failed);
    const samples = get().history[id] ?? [];
    const previous = samples[samples.length - 1];

    const retention = historyRetentionMs(useUi.getState().historyRetention);
    if (
      previous &&
      sample.at - previous.at < HISTORY_SAMPLE_INTERVAL &&
      sample.health === previous.health
    ) {
      return;
    }

    set((state) => ({
      history: {
        ...state.history,
        [id]: [...samples.filter((entry) => entry.at >= sample.at - retention), sample].slice(
          -Math.ceil(retention / HISTORY_SAMPLE_INTERVAL)
        ),
      },
    }));
    persistHistory();
  }

  function persistHealth() {
    if (isServerMode()) return;
    clearTimeout(healthTimer);
    healthTimer = setTimeout(() => {
      const obj: Record<string, boolean> = {};
      healthyById.forEach((v, k) => {
        obj[k] = v;
      });
      void setItem('serviceHealth', obj);
    }, 250);
  }

  function persistLastStates() {
    if (isServerMode()) return;
    clearTimeout(lastStateTimer);
    lastStateTimer = setTimeout(() => {
      void setItem('serviceLastStates', JSON.parse(JSON.stringify(get().lastStates)));
    }, 250);
  }

  function updateLastState(id: string, health: 'ok' | 'warn' | 'bad', error?: string) {
    set((state) => ({
      lastStates: {
        ...state.lastStates,
        [id]: { health, error, updatedAt: Date.now() },
      },
    }));
    persistLastStates();
  }

  function persistSnapshots() {
    if (isServerMode()) return;
    clearTimeout(snapshotTimer);
    snapshotTimer = setTimeout(() => {
      void setItem('serviceSnapshots', JSON.parse(JSON.stringify(get().snapshots)));
    }, 250);
  }

  function updateSnapshot(id: string, data: ServiceSnapshot) {
    set((state) => ({
      snapshots: { ...state.snapshots, [id]: data },
    }));
    persistSnapshots();
  }

  async function notifyStatusChange(config: ServiceConfig, healthy: boolean) {
    const ui = useUi.getState();
    if (!isTauri() || !ui.notificationsEnabled) return;

    const serviceName = config.name;
    const logo = META[config.type as keyof typeof META]?.logo;

    try {
      if (!(await isPermissionGranted())) {
        useUi.setState({ notificationsEnabled: false });
        ui.showToast(t('notification.permissionDenied'), 'error');
        return;
      }

      let icon: string | undefined;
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

      sendNotification({
        title: t('notification.title'),
        body: t(healthy ? 'notification.recovered' : 'notification.issue', { name: serviceName }),
        ...(icon ? { icon } : {}),
      });
    } catch {
      console.error('Failed to send the status notification');
      ui.showToast(t('notification.failed'), 'error');
    }
  }

  async function snapshotFor(config: ServiceConfig): Promise<ServiceSnapshot> {
    const adapter = await adapterFor(config);
    const stillActive = () =>
      useServices.getState().get(config.id) !== undefined && !config.monitoringPaused;

    try {
      const data = await adapter.snapshot();
      if (!stillActive()) return data;

      recordSample(config.id, data);
      const healthy = data.health === 'ok';
      const previousHealthy = healthyById.get(config.id);
      healthyById.set(config.id, healthy);
      persistHealth();
      updateLastState(config.id, data.health, undefined);
      updateSnapshot(config.id, data);
      if (previousHealthy !== undefined && previousHealthy !== healthy) {
        void notifyStatusChange(config, healthy);
      }
      return data;
    } catch (error) {
      if (stillActive()) {
        recordSample(config.id, undefined, true);
        if (healthyById.get(config.id) === true) {
          healthyById.set(config.id, false);
          persistHealth();
          void notifyStatusChange(config, false);
        }
        updateLastState(config.id, 'bad', (error as Error).message);
      }
      throw error;
    }
  }

  async function loadActions(id: string) {
    const services = useServices.getState();
    const config = services.get(id);
    if (!config) return;

    try {
      await adapterFor(config);
    } catch (error) {
      console.error(`Failed to load actions for service ${config.name}`);
      useUi.getState().showToast((error as Error).message, 'error');
    }
  }

  async function refresh(id: string) {
    const services = useServices.getState();
    const config = services.get(id);
    if (!config || config.monitoringPaused) return;

    try {
      await queryClient.fetchQuery({
        queryKey: snapshotQueryKey(id),
        queryFn: () => snapshotFor(config),
      });
    } catch (e) {
      console.error(`Refresh failed for ${config.name}:`, e);
    }
  }

  function actionsFor(id: string): ServiceAction[] {
    const config = useServices.getState().get(id);
    const cached = config ? adapterCache.get(id) : undefined;
    return cached && cached.config === config ? (cached.adapter.actions ?? []) : [];
  }

  async function runAction(serviceId: string, action: ServiceAction) {
    const key = `${serviceId}:${action.id}`;
    if (get().busyActions[key]) return;
    set((state) => ({ busyActions: { ...state.busyActions, [key]: true } }));
    try {
      useUi.getState().showToast(await action.run());
      setTimeout(() => void refresh(serviceId), 1500);
    } catch (e) {
      useUi.getState().showToast((e as Error).message, 'error');
    } finally {
      set((state) => ({ busyActions: { ...state.busyActions, [key]: false } }));
    }
  }

  async function start() {
    if (started) return;
    started = true;
    const generation = ++startGeneration;

    // In server mode: do NOT pre-load entire history for all services on startup.
    // History will be fetched on-demand per-service using useInfiniteQuery in UI components.
    if (isServerMode()) {
      try {
        // Still load lastStates (health) from API
        const serviceIds = useServices.getState().list.map((service) => service.id);
        const healthPromises = serviceIds.map((id) => healthFor(id));
        const healthResults = await Promise.all(healthPromises);
        const lastStates: Record<
          string,
          { health: 'ok' | 'warn' | 'bad'; error?: string; updatedAt: number }
        > = {};
        healthResults.forEach((h, index) => {
          const id = serviceIds[index];
          if (h.health !== 'unknown') {
            lastStates[id] = {
              health: h.health,
              error: h.error,
              updatedAt: h.updatedAt ?? Date.now(),
            };
          }
        });
        set({ lastStates });
      } catch {
        console.error('Failed to load the service health states');
        useUi.getState().showToast(t('err.storageRead'), 'error');
      }

      if (!started || generation !== startGeneration) return;
      return;
    }

    // Desktop mode: load from localStorage
    try {
      const savedHealth = await getItem<Record<string, boolean>>('serviceHealth', {});
      Object.entries(savedHealth ?? {}).forEach(([id, value]) => {
        healthyById.set(id, Boolean(value));
      });
    } catch {
      // ignore
    }

    try {
      const savedLast = await getItem<
        Record<string, { health: 'ok' | 'warn' | 'bad'; error?: string; updatedAt: number }>
      >('serviceLastStates', {});
      set({ lastStates: savedLast ?? {} });
    } catch {
      // ignore
    }

    try {
      const savedSnapshots = await getItem<Record<string, ServiceSnapshot>>('serviceSnapshots', {});
      const snapshots = savedSnapshots ?? {};
      set({ snapshots });
      Object.entries(snapshots).forEach(([id, data]) => {
        queryClient.setQueryData(snapshotQueryKey(id), data);
      });
    } catch {
      // ignore
    }

    try {
      const serviceIds = useServices.getState().list.map((service) => service.id);
      const history = await loadHistory(
        serviceIds,
        undefined,
        historyRetentionMs(useUi.getState().historyRetention)
      );
      set({ history });
    } catch {
      console.error('Failed to load the service history');
      useUi.getState().showToast(t('err.storageRead'), 'error');
    }

    if (!started || generation !== startGeneration) return;
  }

  function stop() {
    started = false;
    startGeneration += 1;
    clearTimeout(historyTimer);
    clearTimeout(healthTimer);
    clearTimeout(lastStateTimer);
    clearTimeout(snapshotTimer);
    if (!isServerMode()) {
      void setItem('history', JSON.parse(JSON.stringify(get().history)));
      const obj: Record<string, boolean> = {};
      healthyById.forEach((v, k) => {
        obj[k] = v;
      });
      void setItem('serviceHealth', obj);
      void setItem('serviceLastStates', JSON.parse(JSON.stringify(get().lastStates)));
      void setItem('serviceSnapshots', JSON.parse(JSON.stringify(get().snapshots)));
    }
  }

  return {
    history: {},
    lastStates: {},
    snapshots: {},
    busyActions: {},
    stateOf,
    historyOf,
    loadActions,
    snapshotFor,
    refresh,
    actionsFor,
    runAction,
    start,
    stop,
  };
});
