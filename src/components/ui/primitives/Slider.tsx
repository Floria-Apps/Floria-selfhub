import React, { useState, useCallback, useRef } from 'react';
import { cn } from '@/lib/m3e/cn';

interface SliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  className?: string;
  label?: string;
}

export function Slider({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  disabled = false,
  className,
  label,
}: SliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const percentage = ((value - min) / (max - min)) * 100;

  const handleChange = useCallback(
    (clientX: number) => {
      const track = trackRef.current;
      if (!track) return;

      const rect = track.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const rawValue = min + ratio * (max - min);
      const stepped = Math.round(rawValue / step) * step;
      onChange(Math.max(min, Math.min(max, stepped)));
    },
    [min, max, step, onChange]
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (disabled) return;
      setIsDragging(true);
      handleChange(e.clientX);
    },
    [disabled, handleChange]
  );

  const handleTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (disabled) return;
      setIsDragging(true);
      handleChange(e.touches[0].clientX);
    },
    [disabled, handleChange]
  );

  React.useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => handleChange(e.clientX);
    const handleTouchMove = (e: TouchEvent) => handleChange(e.touches[0].clientX);
    const handleUp = () => setIsDragging(false);

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleUp);
    document.addEventListener('touchmove', handleTouchMove);
    document.addEventListener('touchend', handleUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleUp);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleUp);
    };
  }, [isDragging, handleChange]);

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {label && <span className="text-label-large text-on-surface">{label}</span>}
      <div
        ref={trackRef}
        className={cn(
          'relative flex h-6 cursor-pointer touch-none items-center select-none',
          disabled && 'cursor-not-allowed opacity-50'
        )}
        onMouseDown={handleMouseDown}
        onTouchStart={handleTouchStart}
        role="slider"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={label ? `${label}: ${value}` : String(value)}
        aria-disabled={disabled}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault();
            onChange(Math.max(min, value - step));
          } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault();
            onChange(Math.min(max, value + step));
          }
        }}
      >
        <div className="bg-surface-container-high absolute inset-x-0 h-2 rounded-full">
          <div
            className="bg-primary h-full rounded-full transition-all duration-75"
            style={{ width: `${percentage}%` }}
          />
        </div>
        <div
          className={cn(
            'bg-primary border-primary shadow-elevation-1 absolute h-5 w-5 rounded-full border-2 transition-transform',
            isDragging ? 'scale-125' : 'scale-100'
          )}
          style={{ left: `calc(${percentage}% - 10px)` }}
        />
      </div>
      <div className="text-body-small text-on-surface-variant flex justify-between">
        <span>{min}</span>
        <span className="text-on-surface font-medium">{value}</span>
        <span>{max}</span>
      </div>
    </div>
  );
}

interface RangeSliderProps {
  value: [number, number];
  min?: number;
  max?: number;
  step?: number;
  onChange: ([start, end]: [number, number]) => void;
  disabled?: boolean;
  className?: string;
  label?: string;
}

export function RangeSlider({
  value: [start, end],
  min = 0,
  max = 100,
  step = 1,
  onChange,
  disabled = false,
  className,
  label,
}: RangeSliderProps) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {label && <span className="text-label-large text-on-surface">{label}</span>}
      <div className="relative h-6">
        <div className="bg-surface-container-high absolute inset-x-0 mt-2 h-2 rounded-full" />
        <div
          className="bg-primary absolute mt-2 h-2 rounded-full"
          style={{
            left: `${((start - min) / (max - min)) * 100}%`,
            width: `${((end - start) / (max - min)) * 100}%`,
          }}
        />
        <Slider
          value={start}
          min={min}
          max={end}
          step={step}
          onChange={(v) => onChange([v, end])}
          disabled={disabled}
          label="Start"
        />
      </div>
    </div>
  );
}
