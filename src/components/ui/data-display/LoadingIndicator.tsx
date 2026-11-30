import { useEffect, useState } from 'react';
import { cn } from '@/lib/m3e/cn';

const SHAPES = [
  'M24 3 C35.6 3 45 12.4 45 24 C45 35.6 35.6 45 24 45 C12.4 45 3 35.6 3 24 C3 12.4 12.4 3 24 3 Z',
  'M24 2 C36 2 46 12 46 24 C46 36 36 46 24 46 C12 46 2 36 2 24 C2 12 12 2 24 2 Z',
  'M24 2 C29 8 40 19 46 24 C40 29 29 40 24 46 C19 40 8 29 2 24 C8 19 19 8 24 2 Z',
  'M24 2 C36 2 35 13 46 24 C35 35 36 46 24 46 C12 46 13 35 2 24 C13 13 12 2 24 2 Z',
  'M24 3 C36 3 45 11 45 24 C45 37 36 45 24 45 C12 45 3 37 3 24 C3 11 12 3 24 3 Z',
  'M24 2 C37 4 44 12 46 24 C44 36 36 44 24 46 C12 44 4 36 2 24 C4 12 12 4 24 2 Z',
  'M24 2 C35 2 38 13 46 24 C38 35 35 46 24 46 C13 46 10 35 2 24 C10 13 13 2 24 2 Z',
] as const;

const MORPH_VALUES = [...SHAPES, SHAPES[0]].join(';');
const MORPH_TIMES = '0;0.142857;0.285714;0.428571;0.571429;0.714286;0.857143;1';
const SPRING_SPLINES = Array.from({ length: SHAPES.length }, () => '0.34 1.56 0.64 1').join(';');

type LoadingIndicatorProps = {
  variant?: 'default' | 'contained';
  size?: number;
  speed?: number;
  label?: string | null;
  className?: string;
};

export function LoadingIndicator({
  variant = 'default',
  size = 48,
  speed = 1,
  label = 'Loading',
  className,
}: LoadingIndicatorProps) {
  const [reducedMotion, setReducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const playbackSpeed = Number.isFinite(speed) ? Math.max(speed, 0) : 1;
  const dimension = Number.isFinite(size) ? Math.max(size, 0) : 48;
  const glyphSize = variant === 'contained' ? dimension * 0.62 : dimension;
  const duration = playbackSpeed > 0 ? `${1.8 / playbackSpeed}s` : '1.8s';
  const paused = playbackSpeed === 0 || reducedMotion;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  return (
    <span
      className={cn(
        'text-primary grid shrink-0 place-items-center',
        variant === 'contained' && 'bg-primary-container text-on-primary-container rounded-full',
        className
      )}
      style={{ width: dimension, height: dimension }}
      role={label ? 'status' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
    >
      <svg
        viewBox="0 0 48 48"
        width={glyphSize}
        height={glyphSize}
        fill="currentColor"
        aria-hidden="true"
        focusable="false"
        className="motion-safe:animate-spin"
        style={{
          animationDuration: duration,
          animationPlayState: paused ? 'paused' : undefined,
        }}
      >
        <path d={SHAPES[0]}>
          <animate
            attributeName="d"
            begin={paused ? 'indefinite' : '0s'}
            dur={duration}
            values={MORPH_VALUES}
            keyTimes={MORPH_TIMES}
            keySplines={SPRING_SPLINES}
            calcMode="spline"
            repeatCount="indefinite"
          />
        </path>
      </svg>
    </span>
  );
}
