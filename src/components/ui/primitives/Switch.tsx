import React from 'react';
import { cn } from '@/lib/m3e/cn';

export function Switch({
  modelValue,
  label,
  onChange,
}: {
  modelValue: boolean;
  label: string;
  onChange?: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={modelValue}
      aria-label={label}
      onClick={() => onChange?.(!modelValue)}
      className={cn(
        'focus-visible:focus-ring relative h-8 w-14 rounded-full border-2 transition-colors',
        modelValue ? 'border-primary bg-primary' : 'border-outline bg-surface-container-high'
      )}
    >
      <span
        className={cn(
          'absolute top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-full transition-all',
          modelValue ? 'bg-on-primary left-6' : 'bg-outline left-1'
        )}
      >
        <span className="state-layer" />
      </span>
    </button>
  );
}
