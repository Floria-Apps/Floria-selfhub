import { describe, expect, it, vi } from 'vitest';
import type { ServiceConfig } from '@/services/types';
import type { ServiceDraft } from '@/lib/config';
import { importConfiguration } from '../importConfiguration';

const config = (services: unknown[], groups: string[] = []) =>
  JSON.stringify({ app: 'selfhub', version: 1, services, groups, prefs: { mode: 'dark' } });

describe('importConfiguration', () => {
  it('awaits additions and skips services already present or duplicated in the file', async () => {
    const service = { type: 'cup', name: 'Cup', baseUrl: 'http://cup' };
    const addService = vi.fn(async (draft: ServiceDraft): Promise<ServiceConfig> => ({
      ...draft,
      id: 'new-service',
    }));
    const createGroup = vi.fn(() => true);
    const applyPreferences = vi.fn();

    const result = await importConfiguration(config([service, service], ['Media']), {
      existingServices: [],
      addService,
      createGroup,
      applyPreferences,
    });

    expect(result).toEqual({ ok: true, added: 1 });
    expect(addService).toHaveBeenCalledTimes(1);
    expect(createGroup).toHaveBeenCalledWith('Media');
    expect(applyPreferences).toHaveBeenCalledWith({ mode: 'dark' });
  });

  it('reports how many services were saved before a failure and skips later settings', async () => {
    const failure = new Error('server unavailable');
    const addService = vi
      .fn<(draft: ServiceDraft) => Promise<ServiceConfig>>()
      .mockImplementationOnce(async (draft) => ({ ...draft, id: 'saved' }))
      .mockRejectedValueOnce(failure);
    const createGroup = vi.fn(() => true);
    const applyPreferences = vi.fn();

    const result = await importConfiguration(
      config([
        { type: 'cup', name: 'First', baseUrl: 'http://first' },
        { type: 'cup', name: 'Second', baseUrl: 'http://second' },
      ]),
      {
        existingServices: [],
        addService,
        createGroup,
        applyPreferences,
      }
    );

    expect(result).toEqual({ ok: false, reason: 'failed', added: 1, error: failure });
    expect(createGroup).not.toHaveBeenCalled();
    expect(applyPreferences).not.toHaveBeenCalled();
  });

  it('rejects invalid files without attempting any changes', async () => {
    const addService = vi.fn();

    const result = await importConfiguration('not a config', {
      existingServices: [],
      addService,
      createGroup: vi.fn(() => true),
      applyPreferences: vi.fn(),
    });

    expect(result).toEqual({ ok: false, reason: 'invalid' });
    expect(addService).not.toHaveBeenCalled();
  });
});
