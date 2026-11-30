import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/m3e/cn';

type CardProps = HTMLAttributes<HTMLElement> & {
  as?: 'article' | 'div';
  variant?: 'filled' | 'elevated' | 'outlined';
  interactive?: boolean;
};

const variants = {
  filled: 'bg-surface-container',
  elevated: 'bg-surface-container-low shadow-elevation-1',
  outlined: 'border border-outline-variant bg-surface',
};

export function Card({
  as: Component = 'div',
  variant = 'filled',
  interactive = false,
  className,
  ...props
}: CardProps) {
  return (
    <Component
      data-slot="card"
      data-variant={variant}
      className={cn(
        'text-on-surface relative flex flex-col overflow-hidden rounded-md transition-shadow',
        variants[variant],
        interactive && 'state-layer focus-visible:focus-ring cursor-pointer',
        interactive && variant === 'filled' && 'hover:shadow-elevation-1 active:shadow-elevation-0',
        interactive &&
          variant === 'elevated' &&
          'hover:shadow-elevation-2 active:shadow-elevation-1',
        className
      )}
      {...props}
    />
  );
}
