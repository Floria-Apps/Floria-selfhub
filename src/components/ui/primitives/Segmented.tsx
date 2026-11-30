import React from 'react';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/m3e/cn';

export function Segmented<T extends string | number>({
  options,
  modelValue,
  label,
  onChange,
}: {
  options: { value: T; label: string; icon?: string }[];
  modelValue: T;
  label: string;
  onChange?: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="border-outline-variant inline-flex max-w-full overflow-x-auto rounded-full border p-1"
    >
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={modelValue === option.value}
          onClick={() => onChange?.(option.value)}
          className={cn(
            'text-label-large inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full px-4 whitespace-nowrap transition-colors',
            modelValue === option.value
              ? 'bg-secondary-container text-on-secondary-container'
              : 'text-on-surface-variant hover:bg-surface-container-high'
          )}
        >
          {option.icon && <Icon icon={option.icon} size={18} />}
          {option.label}
        </button>
      ))}
    </div>
  );
}
