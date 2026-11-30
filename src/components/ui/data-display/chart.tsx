import { ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';

import { cn } from '@/lib/m3e/cn';

export type ChartConfig = Record<string, { label: string; color?: string }>;

export type ChartContainerProps = {
  children: React.ReactNode;
  className?: string;
  height?: number;
  config?: ChartConfig;
  /** Accessible description of the chart for screen readers. */
  ariaLabel?: string;
};

export function ChartContainer({
  children,
  className,
  height,
  config,
  ariaLabel,
}: ChartContainerProps) {
  // Inject CSS custom properties from config
  const style = config
    ? {
        ...Object.fromEntries(
          Object.entries(config).map(([key, { color }]) => [`--color-${key}`, color ?? ''])
        ),
      }
    : undefined;

  return (
    <ResponsiveContainer
      width="100%"
      height={height}
      className={cn('min-h-[280px]', className)}
      style={style}
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
    >
      {children}
    </ResponsiveContainer>
  );
}

type TooltipContentItem = {
  name?: string | number;
  value?: number | string;
  color?: string;
  payload?: readonly unknown[];
  stroke?: string;
  fill?: string;
};

type TooltipContentProps = {
  active?: boolean;
  payload?: readonly TooltipContentItem[];
  label?: string | number;
  [key: string]: unknown;
};

function ChartTooltipContentInner({
  active,
  payload,
  label,
  className,
}: TooltipContentProps & { className?: string }) {
  if (!active || !payload || !payload.length) return null;

  return (
    <div
      className={cn(
        'bg-inverse-surface shadow-elevation-3 border-outline-variant/10 min-w-[140px] rounded-2xl border px-4 py-3 text-sm',
        className
      )}
    >
      {label && (
        <div className="text-inverse-on-surface/80 mb-2.5 text-xs font-semibold tracking-widest uppercase">
          {label}
        </div>
      )}
      <div className="flex flex-col gap-2">
        {payload.map((item, index) => (
          <div key={index} className="flex items-center gap-3">
            <span
              className="size-2.5 shrink-0 rounded-full shadow-sm"
              style={{ backgroundColor: item?.color || 'var(--md-sys-color-primary)' }}
              aria-hidden="true"
            />
            <span className="text-inverse-on-surface/90 flex-1 text-xs font-medium">
              {item?.name}
            </span>
            {item?.value != null && (
              <span className="text-inverse-on-surface text-xs font-bold">
                {typeof item.value === 'number'
                  ? item.value < 1
                    ? `${(item.value * 100).toFixed(0)}%`
                    : item.value.toFixed(1)
                  : String(item.value)}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export const ChartTooltipContent = ChartTooltipContentInner;

export function ChartTooltip({
  content = ChartTooltipContent,
  cursor,
  ...props
}: {
  content?: React.ReactElement | ((props: Record<string, unknown>) => React.ReactNode);
  cursor?: boolean | Record<string, unknown>;
  className?: string;
} & Record<string, unknown>) {
  return (
    <RechartsTooltip
      content={content}
      cursor={cursor ?? false}
      separator={': '}
      {...(props as Record<string, unknown>)}
    />
  );
}
