import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { identityTranslate, type Service } from '@/views/shared/types';
import HomeView from '../HomeView';

vi.mock('@/views/dashboard/AvailabilityChart', () => ({
  default: ({
    points,
    t,
  }: {
    points: { at: number; ok: number; warn: number; bad: number }[];
    t: (key: string) => string;
  }) => <section aria-label={t('home.availability')}>{points.length}</section>,
}));

const failedService: Service = {
  id: 'sonarr',
  name: 'Sonarr',
  type: 'sonarr',
  typeLabel: 'Sonarr',
  icon: 'material-symbols:movie-rounded',
  color: '#000000',
  baseUrl: 'http://sonarr.local',
  health: 'bad',
  error: 'Connection failed',
};

describe('HomeView', () => {
  it('prioritizes service status over history and hides the global chart when filtering', async () => {
    render(
      <HomeView
        services={[failedService]}
        availability={[{ at: 1, ok: 4, warn: 0, bad: 1 }]}
        t={identityTranslate}
      />
    );

    const serviceCard = screen.getByRole('article');
    const historyChart = await screen.findByRole('region', { name: 'home.availability' });
    expect(
      serviceCard.compareDocumentPosition(historyChart) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /home\.attentionTitle/ }));

    expect(screen.getByRole('list')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'home.availability' })).not.toBeInTheDocument();
  });

  it('marks stale service data as attention and shows its last check and response time', () => {
    const staleService: Service = {
      ...failedService,
      health: 'ok',
      error: undefined,
      lastCheckedAt: 1,
      lastSuccessAt: 1,
      responseTimeMs: 120,
    };

    render(<HomeView services={[staleService]} t={identityTranslate} />);

    expect(screen.getByText('home.dataStale')).toBeInTheDocument();
    expect(screen.getByText('home.lastCheckedAt')).toBeInTheDocument();
    expect(screen.getByText('home.responseTime')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /home\.attentionTitle/ }));
    expect(screen.getByRole('list')).toBeInTheDocument();
  });

  it('keeps a failed service visibly bad when its data is also stale', () => {
    render(<HomeView services={[{ ...failedService, lastCheckedAt: 1 }]} t={identityTranslate} />);

    expect(screen.getByLabelText('Connection failed')).toBeInTheDocument();
    expect(screen.getByText('home.dataStale')).toBeInTheDocument();
  });
});
