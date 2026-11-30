import { useMemo } from 'react';
import { cn } from '@/lib/m3e/cn';

type CircularProgressProps = {
  value?: number | null;
  max?: number;
  variant?: 'flat' | 'wavy';
  size?: number;
  thickness?: number;
  label?: string;
  className?: string;
};

function createWavyPath(size: number, radius: number, thickness: number) {
  const circumference = 2 * Math.PI * radius;
  const cycles = Math.max(1, Math.round(circumference / 15));
  const amplitude = Math.min(1.6, Math.max(0, radius - thickness / 2));
  const samples = Math.max(120, cycles * 32);
  const points = Array.from({ length: samples + 1 }, (_, index) => {
    const progress = index / samples;
    const angle = progress * Math.PI * 2 - Math.PI / 2;
    const wave = Math.sin(progress * cycles * Math.PI * 2) * amplitude;
    const distance = radius + wave;
    const x = size / 2 + Math.cos(angle) * distance;
    const y = size / 2 + Math.sin(angle) * distance;
    return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
  });
  return points.join(' ');
}

export function CircularProgress({
  value = null,
  max = 100,
  variant = 'flat',
  size,
  thickness = 4,
  label = 'Progress',
  className,
}: CircularProgressProps) {
  const diameter = Number.isFinite(size) ? Math.max(size!, 0) : variant === 'flat' ? 40 : 48;
  const maximum = Number.isFinite(max) && max > 0 ? max : 100;
  const currentValue =
    value !== null && Number.isFinite(value) ? Math.min(Math.max(value, 0), maximum) : null;
  const progress = currentValue === null ? null : currentValue / maximum;
  const strokeWidth = Math.min(
    Math.max(Number.isFinite(thickness) ? thickness : 4, 0),
    diameter / 6
  );
  const radius = Math.max((diameter - strokeWidth) / 2, 0);
  const wavyPath = useMemo(
    () => (variant === 'wavy' ? createWavyPath(diameter, radius, strokeWidth) : ''),
    [diameter, radius, strokeWidth, variant]
  );
  const strokeDashoffset = progress === null ? 0 : 100 * (1 - progress);
  const progressDasharray = progress === null ? '25 75' : '100';

  return (
    <svg
      viewBox={`0 0 ${diameter} ${diameter}`}
      width={diameter}
      height={diameter}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={maximum}
      aria-valuenow={currentValue ?? undefined}
      className={cn(
        'text-primary shrink-0',
        progress === null && 'motion-safe:animate-spin',
        className
      )}
      focusable="false"
    >
      {variant === 'flat' ? (
        <>
          <circle
            cx={diameter / 2}
            cy={diameter / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.16}
            strokeWidth={strokeWidth}
          />
          <circle
            cx={diameter / 2}
            cy={diameter / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={progressDasharray}
            strokeDashoffset={strokeDashoffset}
            transform={`rotate(-90 ${diameter / 2} ${diameter / 2})`}
          />
        </>
      ) : (
        <>
          <path
            d={wavyPath}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.16}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <path
            d={wavyPath}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={progressDasharray}
            strokeDashoffset={strokeDashoffset}
          />
        </>
      )}
    </svg>
  );
}
