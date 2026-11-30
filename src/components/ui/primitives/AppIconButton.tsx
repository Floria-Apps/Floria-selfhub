import React, { useId } from 'react';
import type { ButtonHTMLAttributes } from 'react';
import { Icon } from '@/components/ui/icon';
import { LoadingIndicator } from '@/components/ui/data-display/LoadingIndicator';
import { cn } from '@/lib/m3e/cn';

export interface AppIconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-label'
> {
  /** Full Iconify identifier for the outline variant, e.g. "material-symbols:home-outline-rounded" */
  icon: string;
  /** Full Iconify identifier for the filled variant, e.g. "material-symbols:home-rounded" */
  filledIcon?: string;
  label: string;
  variant?: 'standard' | 'outlined' | 'filled' | 'tonal';
  size?: 'extra-small' | 'small' | 'medium' | 'large' | 'extra-large';
  shape?: 'rounded' | 'square';
  width?: 'default' | 'narrow' | 'wide';
  pressed?: boolean;
  loading?: boolean;
  showTooltip?: boolean;
}

export function AppIconButton({
  icon,
  filledIcon,
  label,
  variant = 'standard',
  size = 'small',
  shape = 'rounded',
  width = 'default',
  pressed,
  loading = false,
  showTooltip = true,
  className,
  disabled,
  ...props
}: AppIconButtonProps) {
  const id = useId();
  const tones = {
    standard: 'text-on-surface-variant',
    outlined: 'border border-outline-variant text-on-surface-variant',
    filled: 'bg-primary text-on-primary',
    tonal: 'bg-secondary-container text-on-secondary-container',
  };
  const dimensions = {
    'extra-small': 'size-8',
    small: 'size-10',
    medium: 'size-12',
    large: 'size-14',
    'extra-large': 'size-20',
  };
  const hasFilledVariant = Boolean(filledIcon);
  return (
    <span className="group relative inline-flex">
      <button
        {...props}
        id={id}
        type={props.type ?? 'button'}
        aria-label={label}
        aria-pressed={pressed}
        aria-busy={loading || undefined}
        disabled={disabled || loading}
        className={cn(
          'motion-effects-fast state-layer focus-visible:focus-ring relative inline-grid shrink-0 place-items-center overflow-hidden transition-colors disabled:pointer-events-none disabled:opacity-50',
          dimensions[size],
          shape === 'rounded' ? 'rounded-full' : 'rounded-xl',
          width === 'narrow' && 'px-1',
          width === 'wide' && 'px-3',
          tones[variant],
          pressed && variant === 'standard' && 'bg-secondary-container text-on-secondary-container',
          className
        )}
      >
        {loading ? (
          <LoadingIndicator size={20} label={null} className="text-current" />
        ) : hasFilledVariant ? (
          // M3 "auto" fill: show outline when unpressed, filled when pressed
          <span
            data-slot="icon"
            className="m3-icon-auto inline-flex shrink-0 items-center justify-center align-middle"
            style={{ width: 20, height: 20 }}
          >
            <Icon icon={icon} size={20} className="m3-icon-outline" />
            {filledIcon && <Icon icon={filledIcon} size={20} className="m3-icon-filled" />}
          </span>
        ) : (
          <Icon icon={icon} size={20} />
        )}
      </button>
      {showTooltip && (
        <span
          role="tooltip"
          className="bg-inverse-surface text-label-small text-inverse-on-surface shadow-elevation-2 pointer-events-none absolute top-full left-1/2 z-50 mt-2 -translate-x-1/2 rounded-lg px-3 py-1.5 whitespace-nowrap opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
        >
          {label}
        </span>
      )}
    </span>
  );
}
