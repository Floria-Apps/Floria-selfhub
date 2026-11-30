import React from 'react';
import { Icon } from '@/components/ui/icon';
import { StatusDot } from '../primitives/StatusDot';

export function ServiceStatus({
  state,
  paused = false,
  showLabel = true,
  labels = {},
}: {
  state: 'ok' | 'warn' | 'bad' | 'loading';
  paused?: boolean;
  showLabel?: boolean;
  labels?: Record<string, string>;
}) {
  return (
    <span className="inline-flex items-center gap-2">
      {paused ? (
        <>
          <Icon icon="material-symbols:pause-circle-rounded" size={18} />
          <span>{labels.paused ?? 'Monitoramento pausado'}</span>
        </>
      ) : (
        <>
          <StatusDot state={state} decorative />
          <span>{showLabel && (labels[state] ?? state)}</span>
        </>
      )}
    </span>
  );
}
