import React, { type ReactNode } from 'react';
import { cn } from '@/lib/m3e/cn';
import { Icon } from '@/components/ui/icon';

interface BadgeProps {
  children: ReactNode;
  variant?:
    'default' | 'primary' | 'secondary' | 'tertiary' | 'error' | 'warning' | 'success' | 'info';
  size?: 'small' | 'medium' | 'large';
  dot?: boolean;
  icon?: string;
  className?: string;
}

const variantClasses = {
  default: 'bg-surface-container-high text-on-surface',
  primary: 'bg-primary-container text-on-primary-container',
  secondary: 'bg-secondary-container text-on-secondary-container',
  tertiary: 'bg-tertiary-container text-on-tertiary-container',
  error: 'bg-error-container text-on-error-container',
  warning: 'bg-warn-container text-on-warn-container',
  success: 'bg-ok-container text-on-ok-container',
  info: 'bg-primary-container text-on-primary-container',
};

const sizeClasses = {
  small: 'px-2 py-0.5 text-body-small min-w-[24px] gap-1',
  medium: 'px-2.5 py-1 text-label-small min-w-[28px] gap-1.5',
  large: 'px-3 py-1.5 text-label-large min-w-[32px] gap-2',
};

export function Badge({
  children,
  variant = 'default',
  size = 'medium',
  dot = false,
  icon,
  className,
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded-full font-medium transition-colors',
        variantClasses[variant],
        dot ? 'h-2 w-2 min-w-0 p-0' : sizeClasses[size],
        className
      )}
    >
      {icon && !dot && <Icon icon={icon} size={16} />}
      {!dot && children}
    </span>
  );
}

interface StatusBadgeProps {
  state: 'ok' | 'warn' | 'bad' | 'loading' | 'paused';
  label?: string;
  size?: 'small' | 'medium' | 'large';
  className?: string;
}

export function StatusBadge({ state, label, size = 'medium', className }: StatusBadgeProps) {
  const config = {
    ok: {
      variant: 'success' as const,
      icon: 'material-symbols:check-circle-rounded',
      defaultLabel: 'Ok',
    },
    warn: {
      variant: 'warning' as const,
      icon: 'material-symbols:warning-rounded',
      defaultLabel: 'Warn',
    },
    bad: { variant: 'error' as const, icon: 'material-symbols:error-rounded', defaultLabel: 'Bad' },
    loading: {
      variant: 'info' as const,
      icon: 'material-symbols:hourglass-top-rounded',
      defaultLabel: 'Loading',
    },
    paused: {
      variant: 'secondary' as const,
      icon: 'material-symbols:pause-circle-rounded',
      defaultLabel: 'Paused',
    },
  };

  const { variant, icon, defaultLabel } = config[state];
  const text = label || defaultLabel;

  return (
    <Badge variant={variant} size={size} icon={icon} className={className}>
      {text}
    </Badge>
  );
}
