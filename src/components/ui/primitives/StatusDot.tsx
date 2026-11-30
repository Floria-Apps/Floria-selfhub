import React from 'react';
import { cn } from '@/lib/m3e/cn';

export function StatusDot({
  state,
  decorative = false,
  label,
}: {
  state: 'ok' | 'warn' | 'bad' | 'loading' | 'paused';
  decorative?: boolean;
  label?: string;
}) {
  const colors = {
    ok: 'bg-ok',
    warn: 'bg-warn',
    bad: 'bg-bad',
    loading: 'bg-outline',
    paused: 'bg-outline-variant',
  };
  const color = colors[state];
  return (
    <span
      className={cn(
        'inline-block size-2.5 shrink-0 rounded-full transition-colors',
        color,
        state === 'loading' && 'animate-pulse'
      )}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : (label ?? state)}
      aria-hidden={decorative || undefined}
    />
  );
}
