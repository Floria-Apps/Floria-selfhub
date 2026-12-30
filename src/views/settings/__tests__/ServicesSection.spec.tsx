import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { identityTranslate, type Service } from '@/views/shared/types';
import { ServicesSection } from '../ServicesSection';

const service: Service = {
  id: 'media-server',
  name: 'Media server',
  type: 'jellyfin',
  typeLabel: 'Jellyfin',
  icon: 'material-symbols:video-library-rounded',
  color: '#7655c2',
  baseUrl: 'http://localhost:8096',
  health: 'ok',
};

describe('ServicesSection', () => {
  it('keeps organization fields collapsed until requested', () => {
    render(
      <ServicesSection
        services={[service]}
        allServices={[service]}
        groups={[]}
        preferences={{}}
        t={identityTranslate}
        searchQuery=""
        onAdd={vi.fn()}
        onOpen={vi.fn()}
        onEdit={vi.fn()}
        onAlias={vi.fn()}
        onGroup={vi.fn()}
        onOrganize={vi.fn()}
        onMonitoring={vi.fn()}
        onConfirmRemove={vi.fn()}
      />
    );

    expect(screen.queryByLabelText('settings.alias')).not.toBeInTheDocument();

    const editButton = screen.getByRole('button', { name: 'settings.editAliasAndGroup' });
    fireEvent.click(editButton);

    expect(editButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('settings.alias')).toBeInTheDocument();
  });
});
