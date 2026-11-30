import React from 'react';
import type { ButtonHTMLAttributes } from 'react';
import { Icon } from '@/components/ui/icon';
import { LoadingIndicator } from '@/components/ui/data-display/LoadingIndicator';
import { cn } from '@/lib/m3e/cn';

export type ButtonVariant = 'filled' | 'tonal' | 'elevated' | 'outlined' | 'text';
export type ButtonSize = 'extra-small' | 'small' | 'medium' | 'large' | 'extra-large';

export interface AppButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Full Iconify identifier for the leading icon */
  icon?: string;
  /** Full Iconify identifier for the trailing icon */
  trailingIcon?: string;
  loading?: boolean;
  danger?: boolean;
}

const buttonVariants: Record<ButtonVariant, string> = {
  filled: 'bg-primary text-on-primary shadow-elevation-0',
  tonal: 'bg-secondary-container text-on-secondary-container',
  elevated: 'bg-surface-container-low text-primary shadow-elevation-1',
  outlined: 'border border-outline-variant text-primary',
  text: 'text-primary',
};

const buttonSizes: Record<ButtonSize, string> = {
  'extra-small': 'min-h-8 gap-2 px-3 text-label-medium',
  small: 'min-h-10 gap-2 px-4 text-label-large',
  medium: 'min-h-12 gap-3 px-6 text-label-large',
  large: 'min-h-14 gap-3 px-7 text-title-small',
  'extra-large': 'min-h-24 gap-4 px-8 text-title-medium',
};

export function AppButton({
  variant = 'tonal',
  size = 'small',
  icon,
  trailingIcon,
  loading = false,
  danger = false,
  className,
  children,
  disabled,
  ...props
}: AppButtonProps) {
  return (
    <button
      {...props}
      type={props.type ?? 'button'}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'motion-effects-fast state-layer focus-visible:focus-ring relative inline-flex items-center justify-center overflow-hidden rounded-full font-medium transition-colors disabled:pointer-events-none disabled:opacity-50',
        buttonVariants[variant],
        buttonSizes[size],
        danger && 'bg-error-container text-on-error-container',
        className
      )}
    >
      {loading ? (
        <LoadingIndicator size={18} label={null} className="text-current" />
      ) : icon ? (
        <Icon icon={icon} size={20} />
      ) : null}
      {children}
      {trailingIcon && <Icon icon={trailingIcon} size={20} />}
    </button>
  );
}
