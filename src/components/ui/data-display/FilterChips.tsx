import React from 'react';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/m3e/cn';

export interface FilterChipOption {
  label: string;
  value: string;
  count?: number;
  disabled?: boolean;
}
export function FilterChips({
  options,
  modelValue,
  multi = false,
  ariaLabel = 'Filtrar itens',
  className,
  onChange,
}: {
  options: FilterChipOption[];
  modelValue: string | string[] | null;
  multi?: boolean;
  ariaLabel?: string;
  className?: string;
  onChange?: (value: string | string[] | null) => void;
}) {
  const values = Array.isArray(modelValue) ? modelValue : modelValue == null ? [] : [modelValue];
  const toggle = (value: string) => {
    if (multi)
      onChange?.(
        values.includes(value) ? values.filter((item) => item !== value) : [...values, value]
      );
    else onChange?.(value);
  };
  return (
    <div role="group" aria-label={ariaLabel} className={cn('flex flex-wrap gap-2', className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          disabled={option.disabled}
          aria-pressed={values.includes(option.value)}
          onClick={() => toggle(option.value)}
          className={cn(
            'text-label-large state-layer focus-visible:focus-ring inline-flex min-h-10 shrink-0 items-center gap-2 rounded-sm border px-3 transition-colors disabled:pointer-events-none disabled:opacity-50',
            values.includes(option.value)
              ? 'bg-secondary-container text-on-secondary-container border-transparent'
              : 'border-outline-variant bg-surface text-on-surface-variant'
          )}
        >
          {values.includes(option.value) && (
            <Icon icon="material-symbols:check-rounded" size={18} />
          )}
          <span>{option.label}</span>
          {option.count !== undefined && (
            <span className="text-label-small tabular-nums opacity-80">{option.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}
