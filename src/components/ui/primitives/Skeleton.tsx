import React, { type ReactNode } from 'react';
import { cn } from '@/lib/m3e/cn';

export function Skeleton({
  shape = 'rounded',
  animation = 'wave',
  loaded = false,
  className,
  children,
}: {
  shape?: 'circular' | 'rounded' | 'square' | 'auto';
  animation?: 'pulse' | 'wave' | 'none';
  loaded?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  if (loaded) return <>{children}</>;
  return (
    <span
      aria-hidden="true"
      className={cn(
        'bg-surface-container-high block',
        shape === 'circular' ? 'rounded-full' : shape === 'square' ? 'rounded-none' : 'rounded-2xl',
        animation === 'pulse' && 'animate-pulse',
        animation === 'wave' && 'animate-pulse',
        className
      )}
    />
  );
}
