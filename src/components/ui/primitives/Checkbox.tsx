import React from 'react';
import { cn } from '@/lib/m3e/cn';

export type CheckboxState = 'checked' | 'unchecked' | 'indeterminate';

interface CheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
  description?: string;
  className?: string;
}

export function Checkbox({
  checked,
  indeterminate = false,
  onChange,
  disabled,
  label,
  description,
  className,
}: CheckboxProps) {
  const state: CheckboxState = indeterminate ? 'indeterminate' : checked ? 'checked' : 'unchecked';

  const handleClick = () => {
    if (!disabled) {
      onChange?.(!checked);
    }
  };

  return (
    <label
      className={cn(
        'focus-within-ring flex cursor-pointer items-start gap-3 rounded-xl select-none',
        disabled && 'cursor-not-allowed opacity-50',
        className
      )}
    >
      <div className="relative">
        <input
          type="checkbox"
          checked={checked}
          ref={(el) => {
            if (el) el.indeterminate = indeterminate;
          }}
          className="peer sr-only"
          onChange={() => handleClick()}
          disabled={disabled}
        />
        <div
          className={cn(
            'flex h-6 w-6 items-center justify-center rounded border-2 transition-colors',
            state === 'checked'
              ? 'bg-primary border-primary text-on-primary'
              : 'border-outline-variant bg-transparent',
            disabled && 'cursor-not-allowed'
          )}
        >
          {state === 'checked' && (
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          )}
          {state === 'indeterminate' && <div className="bg-on-primary h-0.5 w-3 rounded-full" />}
        </div>
      </div>
      {(label || description) && (
        <div className="min-w-0 flex-1 pt-0.5">
          {label && (
            <span className="text-body-large text-on-surface block font-medium">{label}</span>
          )}
          {description && (
            <span className="text-body-small text-on-surface-variant block">{description}</span>
          )}
        </div>
      )}
    </label>
  );
}

interface CheckboxGroupProps {
  values: string[];
  onChange?: (values: string[]) => void;
  options: { value: string; label: string; description?: string }[];
  className?: string;
}

export function CheckboxGroup({ values, onChange, options, className }: CheckboxGroupProps) {
  const toggle = (value: string) => {
    const newValues = values.includes(value)
      ? values.filter((v) => v !== value)
      : [...values, value];
    onChange?.(newValues);
  };

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {options.map((option) => (
        <Checkbox
          key={option.value}
          checked={values.includes(option.value)}
          label={option.label}
          description={option.description}
          onChange={() => toggle(option.value)}
        />
      ))}
    </div>
  );
}
