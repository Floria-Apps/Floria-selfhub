import { parseConfig, serviceKey, type ServiceDraft } from '@/lib/config';
import type { ServiceConfig } from '@/services/types';

type ImportActions = {
  existingServices: ServiceConfig[];
  addService: (service: ServiceDraft) => Promise<ServiceConfig>;
  createGroup: (group: string) => boolean;
  applyPreferences: (preferences: unknown) => void;
};

export type ImportConfigurationResult =
  | { ok: true; added: number }
  | { ok: false; reason: 'invalid' }
  | { ok: false; reason: 'failed'; added: number; error: unknown };

export async function importConfiguration(
  text: string,
  actions: ImportActions
): Promise<ImportConfigurationResult> {
  let imported: ReturnType<typeof parseConfig>;
  try {
    imported = parseConfig(text);
  } catch {
    return { ok: false, reason: 'invalid' };
  }

  const existing = new Set(actions.existingServices.map(serviceKey));
  let added = 0;

  try {
    for (const service of imported.services) {
      const key = serviceKey(service);
      if (existing.has(key)) continue;
      await actions.addService(service);
      existing.add(key);
      added += 1;
    }

    for (const group of imported.groups) actions.createGroup(group);
    actions.applyPreferences(imported.prefs);
    return { ok: true, added };
  } catch (error) {
    return { ok: false, reason: 'failed', added, error };
  }
}
