import React from 'react';
import { cn } from '@/lib/m3e/cn';

interface AvatarProps {
  src?: string;
  alt?: string;
  fallback?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  rounded?: boolean;
}

const sizeClasses = {
  xs: 'w-6 h-6 text-body-small',
  sm: 'w-8 h-8 text-label-small',
  md: 'w-10 h-10 text-label-large',
  lg: 'w-12 h-12 text-title-small',
  xl: 'w-16 h-16 text-title-medium',
};

export function Avatar({
  src,
  alt,
  fallback,
  size = 'md',
  className,
  rounded = true,
}: AvatarProps) {
  const [error, setError] = React.useState(false);

  const initials = fallback
    ? fallback.slice(0, 2).toUpperCase()
    : alt
      ? alt.slice(0, 2).toUpperCase()
      : '?';

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 overflow-hidden select-none',
        rounded ? 'rounded-full' : 'rounded-xl',
        sizeClasses[size],
        className
      )}
    >
      {src && !error ? (
        <img
          src={src}
          alt={alt ?? ''}
          loading="lazy"
          onError={() => setError(true)}
          className="h-full w-full object-contain p-1.5"
        />
      ) : (
        <span className="bg-primary-container text-on-primary-container flex h-full w-full items-center justify-center font-medium">
          {initials}
        </span>
      )}
    </span>
  );
}

interface AvatarGroupProps {
  children: React.ReactNode;
  max?: number;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export function AvatarGroup({ children, max = 4, size = 'md', className }: AvatarGroupProps) {
  const avatars = React.Children.toArray(children);
  const displayAvatars = max ? avatars.slice(0, max) : avatars;
  const remaining = max ? avatars.length - max : 0;

  return (
    <div className={cn('flex items-center', className)}>
      {displayAvatars.map((avatar, index) => (
        <span key={index} className={cn('-ml-3 first:ml-0', size)}>
          {React.cloneElement(avatar as React.ReactElement<{ size?: string }>, { size })}
        </span>
      ))}
      {remaining > 0 && <Avatar fallback={`${remaining}+`} size={size} className="ml-3" />}
    </div>
  );
}
