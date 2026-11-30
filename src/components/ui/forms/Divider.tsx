import React from 'react';
import { cn } from '@/lib/m3e/cn';

interface DividerProps extends React.HTMLAttributes<HTMLDivElement> {
  vertical?: boolean;
  inset?: boolean;
}

export function Divider({ vertical = false, inset = false, className, ...props }: DividerProps) {
  return (
    <div
      role="separator"
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      className={cn(
        'shrink-0',
        vertical ? 'h-auto w-px' : 'h-px w-full',
        inset && (vertical ? 'ml-4' : 'mt-4'),
        'bg-outline-variant',
        className
      )}
      {...props}
    />
  );
}

interface SeparatorProps extends React.HTMLAttributes<HTMLDivElement> {
  orientation?: 'horizontal' | 'vertical';
  decorative?: boolean;
}

export function Separator({
  orientation = 'horizontal',
  decorative = true,
  className,
  ...props
}: SeparatorProps) {
  const role = decorative ? undefined : 'separator';
  const ariaOrientation = orientation;

  return (
    <div
      role={role}
      aria-orientation={ariaOrientation}
      className={cn(
        'shrink-0',
        orientation === 'horizontal' ? 'h-px w-full' : 'h-auto w-px',
        'bg-outline-variant',
        className
      )}
      {...props}
    />
  );
}
