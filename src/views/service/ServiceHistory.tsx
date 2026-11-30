import { memo, useMemo } from 'react';
import { cn } from '@/lib/m3e/cn';
import type { HistorySample } from '@/lib/history';
import type { Translate } from '@/views/shared/types';
import { useServiceHistory } from '@/hooks/useServiceHistory';

const range = 7 * 24 * 60 * 60 * 1000;
const slot = range / 48;

const healthColor = (health: HistorySample['health']) =>
  health === 'ok' ? 'bg-ok' : health === 'warn' ? 'bg-warn' : 'bg-bad';

type ServiceHistoryProps = {
  serviceId: string;
  now: number;
  t: Translate;
};

const ServiceHistory = memo(function ServiceHistory({ serviceId, now, t }: ServiceHistoryProps) {
  const { samples, fetchNextPage, hasNextPage, isFetchingNextPage } = useServiceHistory(serviceId);

  const recent = useMemo(
    () =>
      samples
        .filter((sample) => sample.at >= now - range && sample.at <= now)
        .sort((a, b) => a.at - b.at),
    [samples, now]
  );

  const metrics = useMemo(() => {
    const indices = [
      ...new Set(recent.flatMap((sample) => sample.stats.map((stat) => stat.index))),
    ].slice(0, 3);
    return indices.flatMap((index) => {
      const latest = [...recent]
        .reverse()
        .flatMap((sample) => sample.stats)
        .find((stat) => stat.index === index);
      if (!latest) return [];
      return [
        {
          label: latest.label,
          unit: latest.unit,
          points: recent.flatMap((sample) => {
            const stat = sample.stats.find((entry) => entry.index === index);
            return stat ? [{ at: sample.at, value: stat.value }] : [];
          }),
        },
      ];
    });
  }, [recent]);

  const timeline = useMemo(() => {
    const buckets: Array<HistorySample | undefined> = Array.from({ length: 48 });
    const start = now - range;

    for (const sample of recent) {
      const index = Math.min(buckets.length - 1, Math.floor((sample.at - start) / slot));
      if (index >= 0 && index < buckets.length) buckets[index] = sample;
    }

    return buckets.map((sample, index) => ({ start: start + index * slot, sample }));
  }, [recent, now]);

  const metricCards = useMemo(
    () =>
      metrics.map((metric) => {
        const values = metric.points.map((point) => point.value);
        const min = Math.min(...values);
        const max = Math.max(...values);
        const span = max - min || 1;
        const coordinates = metric.points
          .map(
            (point, index) =>
              `${8 + (index / Math.max(1, metric.points.length - 1)) * 284},${72 - ((point.value - min) / span) * 56}`
          )
          .join(' ');
        const latest = metric.points[metric.points.length - 1]?.value;

        return {
          label: metric.label,
          unit: metric.unit,
          coordinates,
          latestValue: latest,
        };
      }),
    [metrics]
  );

  if (!recent.length) {
    return (
      <section className="mt-8" aria-labelledby="service-history-title">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="service-history-title" className="text-xl font-semibold tracking-tight">
            {t('history.title')}
          </h2>
        </div>
        <p className="bg-surface-container-low text-on-surface-variant rounded-2xl p-4 text-sm">
          {t('history.empty')}
        </p>
      </section>
    );
  }

  return (
    <section className="mt-8" aria-labelledby="service-history-title">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="service-history-title" className="text-xl font-semibold tracking-tight">
          {t('history.title')}
        </h2>
        <span className="text-on-surface-variant text-sm">
          {t('history.samples', { count: recent.length })}
        </span>
      </div>

      {/* Timeline visual */}
      <div
        className="bg-surface-container-high mb-6 grid min-h-9 grid-cols-48 gap-1 rounded-2xl px-3 py-2"
        role="img"
        aria-label={t('history.timelineLabel')}
      >
        {timeline.map((point) => (
          <span
            key={point.start}
            className={cn(
              'h-4 min-w-0 rounded-sm',
              point.sample ? healthColor(point.sample.health) : 'bg-surface'
            )}
            title={point.sample ? new Date(point.sample.at).toLocaleString() : t('history.noData')}
          />
        ))}
      </div>

      {/* Métricas */}
      {metricCards.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,220px),1fr))] gap-3">
          {metricCards.map(({ label, unit, coordinates, latestValue }) => (
            <article
              key={label}
              className="bg-surface-container-high shadow-elevation-1 min-w-0 rounded-2xl p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-on-surface-variant truncate text-sm font-medium">{label}</h3>
                <strong className="bg-surface-container shrink-0 rounded-xl px-2 py-1 text-xs">
                  {latestValue?.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                  {unit === '%' ? '%' : unit ? ` ${unit}` : ''}
                </strong>
              </div>

              {/* Mini gráfico de linha SVG */}
              <svg
                className="text-primary mt-3 h-20 w-full"
                viewBox="0 0 300 80"
                preserveAspectRatio="none"
                role="img"
                aria-label={t('history.chartLabel', { title: label })}
              >
                <line
                  x1="8"
                  y1="72"
                  x2="292"
                  y2="72"
                  stroke="currentColor"
                  opacity=".2"
                  strokeDasharray="3 5"
                />
                <polyline
                  points={coordinates}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            </article>
          ))}
        </div>
      )}
      {/* Botão de carregar mais */}
      {hasNextPage && (
        <div className="mt-4 flex justify-center">
          <button
            onClick={() => void fetchNextPage()}
            disabled={isFetchingNextPage}
            className="text-on-surface-variant hover:text-on-surface rounded-lg px-4 py-2 text-sm font-medium transition-colors"
          >
            {isFetchingNextPage ? t('history.loading') : t('history.loadMore')}
          </button>
        </div>
      )}
    </section>
  );
});

export default ServiceHistory;
