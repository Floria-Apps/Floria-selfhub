import { memo, useMemo } from 'react';
import type { AvailabilityPoint } from '@/lib/history';
import type { Translate } from '@/views/shared/types';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/data-display/chart';
const STATUS_COLORS: Record<'ok' | 'warn' | 'bad', string> = {
  ok: 'var(--app-status-ok)',
  warn: 'var(--app-status-warn)',
  bad: 'var(--md-sys-color-error)',
};

const chartConfig: ChartConfig = {
  ok: { label: 'Disponível', color: STATUS_COLORS.ok },
  warn: { label: 'Aviso', color: STATUS_COLORS.warn },
  bad: { label: 'Indisponível', color: STATUS_COLORS.bad },
};

type StatusKey = 'ok' | 'warn' | 'bad';

const formatTime = (at: number | string | Date) => {
  const date = new Date(at);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

type AvailabilityChartProps = {
  points: AvailabilityPoint[];
  t: Translate;
};

const AvailabilityChart = memo(function AvailabilityChart({ points, t }: AvailabilityChartProps) {
  const totals = useMemo(
    () =>
      points.reduce(
        (result, point) => ({
          ok: result.ok + point.ok,
          warn: result.warn + point.warn,
          bad: result.bad + point.bad,
        }),
        { ok: 0, warn: 0, bad: 0 }
      ),
    [points]
  );

  const total = totals.ok + totals.warn + totals.bad;
  const online = total ? Math.round((totals.ok / total) * 100) : undefined;
  const labels = useMemo(
    () => ({
      ok: t('home.availabilityGood'),
      warn: t('home.availabilityWarning'),
      bad: t('home.availabilityBad'),
    }),
    [t]
  );

  const summaryItems = useMemo(
    () =>
      (['ok', 'warn', 'bad'] as StatusKey[]).map((key) => {
        const percent = total ? `${Math.round((totals[key] / total) * 100)}%` : '—';
        return { key, label: labels[key], percent };
      }),
    [labels, totals, total]
  );

  if (!points.length) {
    return null;
  }

  return (
    <section
      className="bg-surface-container-low border-outline-variant/50 mt-6 rounded-2xl border p-4 sm:p-5"
      aria-labelledby="availability-title"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="availability-title" className="text-title-medium font-semibold">
            {t('home.availability')}
          </h2>
          <p className="text-body-small text-on-surface-variant mt-1">
            {t('home.availabilityPeriod')}
          </p>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <strong className="text-primary block text-3xl leading-none font-semibold tracking-tight">
            {online == null ? '—' : `${online}%`}
          </strong>
          <span className="text-on-surface-variant text-label-small mt-1">
            {t('home.availabilityOnlineRate')}
          </span>
        </div>
      </div>

      <div className="bg-surface-container/40 rounded-2xl px-2 pt-2">
        <ChartContainer
          config={chartConfig}
          className="h-52 w-full"
          ariaLabel={t('home.availabilityChartLabel')}
        >
          <BarChart
            data={points}
            margin={{ top: 12, right: 12, bottom: 12, left: 12 }}
            barCategoryGap="40%"
            stackOffset="sign"
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--md-sys-color-outline-variant)"
              strokeDasharray="4 4"
              opacity={0.3}
            />
            <XAxis
              dataKey="at"
              tick={{
                fontSize: 11,
                fontWeight: 500,
                fill: 'var(--md-sys-color-on-surface-variant)',
              }}
              axisLine={false}
              tickLine={false}
              tickMargin={14}
              tickFormatter={formatTime}
            />
            <YAxis hide />

            <ChartTooltip content={ChartTooltipContent} />

            <Bar
              dataKey="ok"
              name={labels.ok}
              fill="var(--color-ok)"
              radius={[6, 6, 0, 0]}
              stackId="a"
              isAnimationActive={false}
            />
            <Bar
              dataKey="warn"
              name={labels.warn}
              fill="var(--color-warn)"
              radius={0}
              stackId="a"
              isAnimationActive={false}
            />
            <Bar
              dataKey="bad"
              name={labels.bad}
              fill="var(--color-bad)"
              radius={[0, 0, 6, 6]}
              stackId="a"
              isAnimationActive={false}
            />
          </BarChart>
        </ChartContainer>
      </div>

      {/* Alternativa textual para leitores de tela, já que o SVG é decorativo. */}
      <table className="sr-only">
        <caption>{t('home.availabilityTable')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('home.availabilityTime')}</th>
            <th scope="col">{labels.ok}</th>
            <th scope="col">{labels.warn}</th>
            <th scope="col">{labels.bad}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.at}>
              <th scope="row">{formatTime(point.at)}</th>
              <td>{point.ok}</td>
              <td>{point.warn}</td>
              <td>{point.bad}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
        {summaryItems.map(({ key, label, percent }) => (
          <div key={key} className="flex items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: STATUS_COLORS[key] }}
              aria-hidden="true"
            />
            <span className="text-body-small text-on-surface-variant">{label}</span>
            <span className="text-label-large font-medium">{percent}</span>
          </div>
        ))}
      </div>
    </section>
  );
});

export default AvailabilityChart;
