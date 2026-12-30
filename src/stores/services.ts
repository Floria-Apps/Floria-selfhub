import { create } from 'zustand';
import { getItem, setItem } from '../lib/storage';
import { isServerMode } from '../lib/transport';
import {
  listServices,
  createService,
  updateService,
  removeService,
  type CreateServiceBody,
  type ServiceView,
} from '../lib/server-client';
import type { ServiceConfig, ServiceType } from '../services/types';

export const DEFAULT_SERVICE_GROUPS: Partial<Record<ServiceType, string>> = {
  sonarr: '*arr',
  radarr: '*arr',
  lidarr: '*arr',
  readarr: '*arr',
  prowlarr: '*arr',
  bazarr: '*arr',
  jellyseerr: 'Mídia',
  immich: 'Mídia',
  qbittorrent: 'Mídia',
  jellyfin: 'Mídia',
  navidrome: 'Mídia',
  'multi-scrobbler': 'Mídia',
  kuma: 'Monitoramento',
  gatus: 'Monitoramento',
  speedtest: 'Rede',
  adguard: 'Rede',
  pihole: 'Rede',
  cup: 'Docker',
  wud: 'Docker',
};

const DEFAULT_GROUP_ORDER = ['*arr', 'Mídia', 'Monitoramento', 'Rede', 'Docker'];

type Organization = Pick<ServiceConfig, 'favorite' | 'group'>;

interface ServicesState {
  list: ServiceConfig[];
  groups: string[];
  ready: boolean;
  load: () => Promise<void>;
  get: (id: string | null | undefined) => ServiceConfig | undefined;
  add: (data: Omit<ServiceConfig, 'id'>) => Promise<ServiceConfig>;
  update: (id: string, data: Omit<ServiceConfig, 'id'>) => Promise<void>;
  updateOrganization: (id: string, organization: Organization) => Promise<void>;
  updateAlias: (id: string, alias: string) => Promise<void>;
  setMonitoringPaused: (id: string, paused: boolean) => Promise<void>;
  setAlertsEnabled: (id: string, enabled: boolean) => Promise<void>;
  move: (id: string, offset: -1 | 1) => void;
  moveBefore: (id: string, targetId: string) => void;
  organize: (id: string, targetId: string | null, organization: Organization) => void;
  moveWithinGroup: (id: string, offset: -1 | 1) => void;
  createGroup: (value: string) => boolean;
  moveGroup: (name: string, offset: -1 | 1) => void;
  removeGroup: (name: string) => boolean;
  remove: (id: string) => Promise<void>;
}

const uniqueGroups = (groupOrder: string[], list: ServiceConfig[]) => {
  const result = [...groupOrder];
  for (const service of list) {
    const group = service.group?.trim();
    if (group && !result.some((item) => item.toLowerCase() === group.toLowerCase()))
      result.push(group);
  }
  return result;
};

const persistList = (list: ServiceConfig[]) => {
  if (!isServerMode()) setItem('services', JSON.parse(JSON.stringify(list)));
};
const persistGroups = (groups: string[]) => {
  if (!isServerMode()) setItem('serviceGroups', [...groups]);
};

/** View do servidor (sem credenciais): segredos ficam no SecretStore do servidor. */
const toServiceConfig = (view: ServiceView): ServiceConfig => ({
  id: view.id,
  type: view.type as ServiceType,
  name: view.name,
  alias: view.alias,
  baseUrl: view.baseUrl,
  token: undefined,
  username: undefined,
  password: undefined,
  slug: view.slug,
  insecure: view.insecure,
  favorite: view.favorite,
  group: view.group,
  monitoringPaused: view.monitoringPaused,
  alertsEnabled: view.alertsEnabled,
});

/** Constrói a ordem de grupos a partir de candidatos, ignorando vazios e duplicados. */
const uniqueGroupOrder = (candidates: unknown[]) =>
  candidates.reduce<string[]>((result, value) => {
    const group = typeof value === 'string' ? value.trim() : '';
    if (group && !result.some((item) => item.toLowerCase() === group.toLowerCase()))
      result.push(group);
    return result;
  }, []);

export const useServices = create<ServicesState>((set, get) => {
  let groupOrder: string[] = [];

  const ensureGroup = (value?: string) => {
    const group = value?.trim();
    if (!group || groupOrder.some((item) => item.toLowerCase() === group.toLowerCase())) return;
    groupOrder = [...groupOrder, group];
    persistGroups(groupOrder);
    set({ groups: uniqueGroups(groupOrder, get().list) });
  };

  const canonicalGroup = (value?: string) => {
    const group = value?.trim();
    return group
      ? (groupOrder.find((item) => item.toLowerCase() === group.toLowerCase()) ?? group)
      : undefined;
  };

  const commitList = (list: ServiceConfig[]) => {
    set({ list, groups: uniqueGroups(groupOrder, list) });
    persistList(list);
  };

  return {
    list: [],
    groups: [],
    ready: false,

    async load() {
      let list: ServiceConfig[];
      let candidates: unknown[];

      if (isServerMode()) {
        // Modo servidor: lista sem credenciais (o servidor guarda os segredos).
        list = (await listServices()).map(toServiceConfig);
        // A ordem vem dos grupos padrão + dos grupos já usados pelos serviços.
        candidates = [...DEFAULT_GROUP_ORDER, ...list.map((s) => s.group?.trim() || undefined)];
      } else {
        // Modo desktop/tauri/web: carrega do localStorage.
        const [savedServices, savedGroups] = await Promise.all([
          getItem<ServiceConfig[]>('services', []),
          getItem<unknown>('serviceGroups', []),
        ]);
        list = savedServices;
        candidates = Array.isArray(savedGroups) ? savedGroups : [];
      }

      groupOrder = uniqueGroupOrder(candidates);

      // Normaliza grupos: serviço sem grupo explícito recebe o do
      // DEFAULT_SERVICE_GROUPS (o ensureGroup no map abaixo o garante).
      let normalizedServices = false;
      const finalList = list.map((service) => {
        const groupName = service.group?.trim() || DEFAULT_SERVICE_GROUPS[service.type];
        ensureGroup(groupName);
        const group = canonicalGroup(groupName);
        if (group === service.group) return service;
        normalizedServices = true;
        return { ...service, group };
      });
      set({ list: finalList, groups: uniqueGroups(groupOrder, finalList), ready: true });
      if (normalizedServices) persistList(finalList);
    },

    get: (id) => get().list.find((service) => service.id === id),

    async add(data) {
      if (isServerMode()) {
        const id = crypto.randomUUID();
        // Build CreateServiceBody with credentials
        const body = {
          id,
          type: data.type,
          name: data.name,
          baseUrl: data.baseUrl,
          alias: data.alias,
          slug: data.slug,
          insecure: data.insecure,
          favorite: data.favorite,
          group: data.group,
          monitoringPaused: data.monitoringPaused,
          alertsEnabled: data.alertsEnabled ?? true,
          token: data.token,
          username: data.username,
          password: data.password,
        };
        const created = await createService(body);
        // Convert ServiceView back to ServiceConfig (no credentials)
        const service: ServiceConfig = {
          id: created.id,
          type: created.type as ServiceType,
          name: created.name,
          alias: created.alias,
          baseUrl: created.baseUrl,
          token: undefined,
          username: undefined,
          password: undefined,
          slug: created.slug,
          insecure: created.insecure,
          favorite: created.favorite,
          group: created.group,
          monitoringPaused: created.monitoringPaused,
          alertsEnabled: created.alertsEnabled,
        };
        commitList([...get().list, service]);
        return service;
      }
      // Desktop mode
      const group = data.group?.trim() || DEFAULT_SERVICE_GROUPS[data.type];
      ensureGroup(group);
      const service: ServiceConfig = {
        ...data,
        group: canonicalGroup(group),
        id: crypto.randomUUID(),
      };
      commitList([...get().list, service]);
      return service;
    },

    async update(id, data) {
      const list = get().list;
      const index = list.findIndex((service) => service.id === id);
      if (index < 0) return;
      const previous = list[index];
      const updated = [...list];
      updated[index] = {
        ...data,
        favorite: previous.favorite,
        group: previous.group,
        monitoringPaused: previous.monitoringPaused,
        alertsEnabled: data.alertsEnabled ?? previous.alertsEnabled,
        id,
      };
      if (isServerMode()) {
        // Build full body with credentials (only include if non-empty string)
        const body: CreateServiceBody = {
          id,
          type: data.type,
          name: data.name,
          baseUrl: data.baseUrl,
          alias: data.alias,
          slug: data.slug,
          insecure: data.insecure,
          favorite: data.favorite,
          group: data.group,
          monitoringPaused: data.monitoringPaused,
          alertsEnabled: updated[index]?.alertsEnabled ?? true,
        };
        if (data.token !== undefined) body.token = data.token;
        if (data.username !== undefined) body.username = data.username;
        if (data.password !== undefined) body.password = data.password;
        await updateService(id, body);
      }
      commitList(updated);
    },

    async updateOrganization(id, organization) {
      const service = get().get(id);
      if (!service) return;
      ensureGroup(organization.group);
      const updated = get().list.map((item) =>
        item.id === id
          ? {
              ...item,
              favorite: organization.favorite,
              group: canonicalGroup(organization.group),
            }
          : item
      );
      if (isServerMode()) {
        const body: CreateServiceBody = {
          id,
          type: service.type,
          name: service.name,
          baseUrl: service.baseUrl,
          alias: service.alias,
          slug: service.slug,
          insecure: service.insecure,
          favorite: organization.favorite,
          group: canonicalGroup(organization.group),
          monitoringPaused: service.monitoringPaused,
          alertsEnabled: service.alertsEnabled ?? true,
        };
        await updateService(id, body);
      }
      commitList(updated);
    },

    async updateAlias(id, alias) {
      if (!get().get(id)) return;
      const normalizedAlias = alias.trim();
      const updated = get().list.map((service) =>
        service.id === id ? { ...service, alias: normalizedAlias || undefined } : service
      );
      if (isServerMode()) {
        const service = get().get(id)!;
        const body: CreateServiceBody = {
          id,
          type: service.type,
          name: service.name,
          baseUrl: service.baseUrl,
          alias: normalizedAlias || undefined,
          slug: service.slug,
          insecure: service.insecure,
          favorite: service.favorite,
          group: service.group,
          monitoringPaused: service.monitoringPaused,
          alertsEnabled: service.alertsEnabled ?? true,
        };
        await updateService(id, body);
      }
      commitList(updated);
    },

    async setMonitoringPaused(id, paused) {
      const service = get().get(id);
      if (!service || service.monitoringPaused === paused) return;
      const updated = get().list.map((item) =>
        item.id === id ? { ...item, monitoringPaused: paused } : item
      );
      commitList(updated);
      if (isServerMode()) {
        const body: CreateServiceBody = {
          id,
          type: service.type,
          name: service.name,
          baseUrl: service.baseUrl,
          alias: service.alias,
          slug: service.slug,
          insecure: service.insecure,
          favorite: service.favorite,
          group: service.group,
          monitoringPaused: paused,
          alertsEnabled: service.alertsEnabled ?? true,
        };
        try {
          await updateService(id, body);
        } catch (error) {
          const current = get().get(id);
          if (current?.monitoringPaused === paused) {
            commitList(
              get().list.map((item) =>
                item.id === id ? { ...item, monitoringPaused: service.monitoringPaused } : item
              )
            );
          }
          throw error;
        }
      }
    },

    async setAlertsEnabled(id, enabled) {
      const service = get().get(id);
      if (!service || (service.alertsEnabled ?? true) === enabled) return;
      commitList(
        get().list.map((item) => (item.id === id ? { ...item, alertsEnabled: enabled } : item))
      );
      if (isServerMode()) {
        const body: CreateServiceBody = {
          id,
          type: service.type,
          name: service.name,
          baseUrl: service.baseUrl,
          alias: service.alias,
          slug: service.slug,
          insecure: service.insecure,
          favorite: service.favorite,
          group: service.group,
          monitoringPaused: service.monitoringPaused,
          alertsEnabled: enabled,
        };
        try {
          await updateService(id, body);
        } catch (error) {
          const current = get().get(id);
          if (current?.alertsEnabled === enabled) {
            commitList(
              get().list.map((item) =>
                item.id === id ? { ...item, alertsEnabled: service.alertsEnabled } : item
              )
            );
          }
          throw error;
        }
      }
    },

    move(id, offset) {
      const list = [...get().list];
      const index = list.findIndex((service) => service.id === id);
      const target = index + offset;
      if (index < 0 || target < 0 || target >= list.length) return;
      const [service] = list.splice(index, 1);
      if (service) list.splice(target, 0, service);
      commitList(list);
    },

    moveBefore(id, targetId) {
      if (id === targetId) return;
      const list = [...get().list];
      const index = list.findIndex((service) => service.id === id);
      if (index < 0 || !list.some((service) => service.id === targetId)) return;
      const [service] = list.splice(index, 1);
      if (!service) return;
      list.splice(
        list.findIndex((item) => item.id === targetId),
        0,
        service
      );
      commitList(list);
    },

    moveWithinGroup(id, offset) {
      const list = [...get().list];
      const service = list.find((item) => item.id === id);
      if (!service) return;
      const siblings = list.filter(
        (item) =>
          Boolean(item.favorite) === Boolean(service.favorite) &&
          (service.favorite ||
            (item.group?.trim().toLowerCase() ?? '') ===
              (service.group?.trim().toLowerCase() ?? ''))
      );
      const siblingIndex = siblings.findIndex((item) => item.id === id);
      const target = siblings[siblingIndex + offset];
      if (!target) return;
      list.splice(
        list.findIndex((item) => item.id === id),
        1
      );
      const adjustedTarget = list.findIndex((item) => item.id === target.id);
      list.splice(adjustedTarget + (offset > 0 ? 1 : 0), 0, service);
      commitList(list);
    },

    organize(id, targetId, organization) {
      const list = [...get().list];
      const index = list.findIndex((service) => service.id === id);
      if (index < 0 || id === targetId) return;
      const [service] = list.splice(index, 1);
      if (!service) return;
      ensureGroup(organization.group);
      const grouped =
        service.group?.trim().toLowerCase() === (organization.group ?? '').trim().toLowerCase();
      const sameAsCurrent = grouped && !targetId && service.favorite === organization.favorite;
      if (sameAsCurrent) return;
      const organized = {
        ...service,
        favorite: organization.favorite,
        group: canonicalGroup(organization.group),
      };
      const targetIndex = targetId ? list.findIndex((item) => item.id === targetId) : -1;
      list.splice(targetIndex < 0 ? list.length : targetIndex, 0, organized);
      commitList(list);
    },

    createGroup(value) {
      const group = value.trim();
      if (!group || get().groups.some((item) => item.toLowerCase() === group.toLowerCase()))
        return false;
      groupOrder = [...groupOrder, group];
      persistGroups(groupOrder);
      set({ groups: uniqueGroups(groupOrder, get().list) });
      return true;
    },

    moveGroup(name, offset) {
      const groups = get().groups;
      const index = groups.findIndex((group) => group === name);
      const target = index + offset;
      if (index < 0 || target < 0 || target >= groups.length) return;
      groupOrder = [...groups];
      const [group] = groupOrder.splice(index, 1);
      if (group) groupOrder.splice(target, 0, group);
      persistGroups(groupOrder);
      set({ groups: uniqueGroups(groupOrder, get().list) });
    },

    removeGroup(name) {
      if (get().list.some((service) => service.group?.trim().toLowerCase() === name.toLowerCase()))
        return false;
      groupOrder = get().groups.filter((group) => group !== name);
      persistGroups(groupOrder);
      set({ groups: uniqueGroups(groupOrder, get().list) });
      return true;
    },

    async remove(id) {
      if (isServerMode()) {
        await removeService(id);
      }
      commitList(get().list.filter((service) => service.id !== id));
    },
  };
});
