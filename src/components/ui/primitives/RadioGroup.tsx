import React, { useCallback } from 'react';
import { cn } from '@/lib/m3e/cn';

interface RadioOption<T extends string | number> {
  value: T;
  label: string;
  description?: string;
}

interface RadioGroupProps<T extends string | number> {
  value: T;
  onChange: (value: T) => void;
  options: RadioOption<T>[];
  name?: string;
  className?: string;
}

export function RadioGroup<T extends string | number>({
  value,
  onChange,
  options,
  name,
  className,
}: RadioGroupProps<T>) {
  const handleChange = useCallback(
    (newValue: T) => {
      onChange(newValue);
    },
    [onChange]
  );

  return (
    <fieldset className={cn('flex flex-col gap-2', className)}>
      <legend className="sr-only">Seleção</legend>
      {options.map((option) => (
        <RadioOptionKey<T>
          key={String(option.value)}
          option={option}
          checked={value === option.value}
          onChange={handleChange}
          name={name}
        />
      ))}
    </fieldset>
  );
}

function RadioOptionKey<T extends string | number>({
  option,
  checked,
  onChange,
  name,
}: {
  option: RadioOption<T>;
  checked: boolean;
  onChange: (value: T) => void;
  name?: string;
}) {
  return (
    <label
      className={cn(
        'focus-within-ring flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-3 transition-colors',
        checked
          ? 'border-primary bg-primary-container/10'
          : 'border-outline-variant hover:border-outline-variant/60 hover:bg-surface-container-high'
      )}
    >
      <div className="relative">
        <input
          type="radio"
          name={name}
          value={String(option.value)}
          checked={checked}
          onChange={() => onChange(option.value)}
          className="peer sr-only"
        />
        <div
          className={cn(
            'flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors',
            checked ? 'border-primary' : 'border-outline-variant'
          )}
        >
          {checked && <div className="bg-primary h-2.5 w-2.5 rounded-full" />}
        </div>
      </div>
      <div className="min-w-0 flex-1 pt-0.5">
        <span className="text-body-large text-on-surface block font-medium">{option.label}</span>
        {option.description && (
          <span className="text-body-small text-on-surface-variant mt-0.5 block">
            {option.description}
          </span>
        )}
      </div>
    </label>
  );
}

interface RadioCardProps<T extends string | number> {
  value: T;
  checked: boolean;
  onChange: (value: T) => void;
  name?: string;
}

export function RadioCard<T extends string | number>({
  value,
  checked,
  onChange,
  name,
}: RadioCardProps<T>) {
  return (
    <label
      className={cn(
        'focus-within-ring flex cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-3 transition-colors',
        checked
          ? 'border-primary bg-primary-container text-on-primary-container'
          : 'border-outline-variant hover:border-outline-variant/60 hover:bg-surface-container-high'
      )}
    >
      <input
        type="radio"
        name={name}
        value={String(value)}
        checked={checked}
        onChange={() => onChange(value)}
        className="sr-only"
      />
      <div
        className={cn(
          'flex h-5 w-5 items-center justify-center rounded-full border-2',
          checked ? 'border-current' : 'border-outline-variant'
        )}
      >
        {checked && <div className="h-2.5 w-2.5 rounded-full bg-current" />}
      </div>
    </label>
  );
}
