import type { ServiceSnapshot } from '@/services/types';

export type SnapshotHealth = 'ok' | 'warn' | 'bad';

export interface LastServiceState {
  health: SnapshotHealth;
  error?: string;
  updatedAt: number;
  lastSuccessAt?: number;
  responseTimeMs?: number;
}

export interface SnapshotMaps {
  history: Record<string, import('@/lib/history').HistorySample[]>;
  lastStates: Record<string, LastServiceState>;
  snapshots: Record<string, ServiceSnapshot>;
}
