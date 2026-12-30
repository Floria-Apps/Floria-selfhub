import type { ServiceSnapshot } from '@/services/types';
import {
  HISTORY_LIMIT,
  HISTORY_RETENTION,
  HISTORY_SAMPLE_INTERVAL,
  makeHistorySample,
  normalizeHistory,
  type HistorySample,
} from '@/lib/history';
import { getItem, setItem } from '@/lib/storage';

export type SnapshotState = {
  loading: boolean;
  error?: string;
  data?: ServiceSnapshot;
  updatedAt?: number;
  /** Last known health/error persisted across restarts, used as a fallback. */
  persistedHealth?: 'ok' | 'warn' | 'bad';
  persistedError?: string;
  persistedUpdatedAt?: number;
  persistedLastSuccessAt?: number;
  persistedResponseTimeMs?: number;
};

/**
 * Record a history sample and persist it to storage.
 * Returns the updated history map.
 */
export async function recordHistory(
  id: string,
  snapshot: ServiceSnapshot | undefined,
  failed: boolean
): Promise<Record<string, HistorySample[]>> {
  const sample = makeHistorySample(snapshot, Date.now(), failed);
  const current = await getItem<Record<string, HistorySample[]>>('history', {});
  const samples = current[id] ?? [];
  const previous = samples[samples.length - 1];

  // Deduplicate: skip if same health and too close in time
  if (
    previous &&
    sample.at - previous.at < HISTORY_SAMPLE_INTERVAL &&
    sample.health === previous.health
  ) {
    return current;
  }

  const history: Record<string, HistorySample[]> = {
    ...current,
    [id]: [
      ...samples.filter((entry: HistorySample) => entry.at >= sample.at - HISTORY_RETENTION),
      sample,
    ].slice(-HISTORY_LIMIT),
  };
  await setItem('history', JSON.parse(JSON.stringify(history)));
  return history;
}

/**
 * Load persisted history from storage.
 */
export async function loadHistory(
  serviceIds: string[],
  now?: number,
  retentionMs?: number
): Promise<Record<string, HistorySample[]>> {
  try {
    const saved = await getItem<unknown>('history', {});
    return normalizeHistory(saved, serviceIds, now, retentionMs);
  } catch {
    console.error('Falha ao carregar o histórico de serviços');
    return {};
  }
}
