import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import AvailabilityChart from '../AvailabilityChart';
import type { AvailabilityPoint } from '@/lib/history';
import { identityTranslate } from '@/views/shared/types';

const points: AvailabilityPoint[] = [
  { at: new Date('2026-11-30T10:00:00Z').getTime(), ok: 3, warn: 1, bad: 0 },
  { at: new Date('2026-11-30T11:00:00Z').getTime(), ok: 2, warn: 0, bad: 2 },
];

describe('AvailabilityChart', () => {
  it('exposes an accessible name for the chart', () => {
    render(<AvailabilityChart points={points} t={identityTranslate} />);

    expect(screen.getByRole('img', { name: 'home.availabilityChartLabel' })).toBeInTheDocument();
  });

  it('provides a text alternative with the underlying data', () => {
    render(<AvailabilityChart points={points} t={identityTranslate} />);

    const table = screen.getByRole('table', { name: 'home.availabilityTable' });
    expect(table).toBeInTheDocument();
    // Header row + one row per point.
    expect(screen.getAllByRole('row')).toHaveLength(points.length + 1);
    expect(screen.getByText('home.availabilityTime')).toBeInTheDocument();
  });
});
