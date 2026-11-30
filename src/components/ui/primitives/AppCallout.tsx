import React, { type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/m3e/cn';

export function AppCallout({
  variant = 'secondary',
  icon,
  label,
  children,
  className,
  ...props
}: {
  variant?: 'primary' | 'secondary' | 'tertiary' | 'error' | 'surface';
  icon?: string;
  label?: string;
  children?: ReactNode;
  className?: string;
} & React.HTMLAttributes<HTMLDivElement>) {
  const roles = {
    primary: 'bg-primary-container text-on-primary-container',
    secondary: 'bg-secondary-container text-on-secondary-container',
    tertiary: 'bg-tertiary-container text-on-tertiary-container',
    error: 'bg-error-container text-on-error-container',
    surface: 'bg-surface-container text-on-surface',
  };
  return (
    <div
      {...props}
      role={props.role ?? 'status'}
      className={cn('rounded-2xl p-4', roles[variant], className)}
    >
      {icon && <Icon icon={icon} className="mr-2 inline-block align-middle" size={20} />}
      {label && <strong className="mr-2">{label}</strong>}
      {children}
    </div>
  );
}
