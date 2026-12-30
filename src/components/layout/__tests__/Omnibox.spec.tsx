import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { identityTranslate, type Service } from '@/views/shared/types';
import Omnibox from '../Omnibox';

const service: Service = {
  id: 'sonarr',
  name: 'Sonarr',
  alias: 'Home Media',
  type: 'sonarr',
  typeLabel: 'Series',
  icon: 'material-symbols:movie-rounded',
  color: '#000000',
  baseUrl: 'http://sonarr.local',
  health: 'ok',
};

describe('Omnibox', () => {
  it('shows aliases as the main result label and opens the service with Enter', () => {
    const onOpen = vi.fn();
    render(
      <Omnibox
        services={[service]}
        hideAddresses={false}
        focusTick={0}
        t={identityTranslate}
        onOpen={onOpen}
        onAdd={vi.fn()}
        onNewTab={vi.fn()}
        onSettings={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'omni.aria (Ctrl+L)' }));
    const input = screen.getByRole('combobox', { name: 'omni.aria' });
    fireEvent.change(input, { target: { value: 'Home Media' } });

    const serviceGroup = screen.getByRole('group', { name: 'omni.services' });
    const option = within(serviceGroup).getByRole('option');
    expect(within(option).getByText('Home Media')).toBeInTheDocument();
    expect(within(option).getByText('Sonarr · Series')).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onOpen).toHaveBeenCalledWith('sonarr');
  });

  it('offers Add service and announces no service matches', () => {
    const onAdd = vi.fn();
    render(
      <Omnibox
        services={[]}
        hideAddresses={false}
        focusTick={0}
        t={identityTranslate}
        onOpen={vi.fn()}
        onAdd={onAdd}
        onNewTab={vi.fn()}
        onSettings={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'omni.aria (Ctrl+L)' }));
    const input = screen.getByRole('combobox', { name: 'omni.aria' });
    fireEvent.change(input, { target: { value: 'unknown-service' } });

    expect(screen.getByRole('status')).toHaveTextContent('omni.none');
    const actionGroup = screen.getByRole('group', { name: 'omni.actions' });
    const addOption = within(actionGroup).getByRole('option', { name: 'service.add' });
    expect(addOption.querySelector('svg')).not.toBeNull();

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onAdd).toHaveBeenCalledOnce();
  });
});
