import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { identityTranslate, type Service } from '@/views/shared/types';
import SettingsView from '../SettingsView';

const activeService: Service = {
  id: 'active-service',
  name: 'Zulu active',
  type: 'jellyfin',
  typeLabel: 'Jellyfin',
  icon: 'material-symbols:video-library-rounded',
  color: '#7655c2',
  baseUrl: 'http://localhost:8096',
  health: 'ok',
};

const pausedService: Service = {
  ...activeService,
  id: 'paused-service',
  name: 'Alpha paused',
  group: 'Media',
  monitoringPaused: true,
};

describe('SettingsView service ordering', () => {
  it('keeps active services ahead of paused services regardless of group or name', () => {
    render(<SettingsView services={[pausedService, activeService]} t={identityTranslate} />);

    fireEvent.click(screen.getByRole('button', { name: 'settings.services' }));

    const list = screen.getByRole('list', { name: 'settings.servicesList' });
    const items = within(list).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Zulu active');
    expect(items[1]).toHaveTextContent('Alpha paused');
  });
});

describe('SettingsView config import', () => {
  it('keeps import pending until the async handler succeeds', async () => {
    let finishImport: (success: boolean) => void = () => undefined;
    const onImport = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          finishImport = resolve;
        })
    );
    render(<SettingsView services={[]} t={identityTranslate} onImport={onImport} />);

    fireEvent.click(screen.getByRole('button', { name: 'settings.data' }));
    const input = screen.getByLabelText('settings.import');
    fireEvent.change(input, { target: { value: '{"app":"selfhub"}' } });
    const button = screen.getByRole('button', { name: 'settings.importBtn' });
    fireEvent.click(button);

    expect(button).toBeDisabled();
    expect(onImport).toHaveBeenCalledWith('{"app":"selfhub"}');

    finishImport(true);
    await waitFor(() => expect(input).toHaveValue(''));
    fireEvent.change(input, { target: { value: 'another config' } });
    expect(button).toBeEnabled();
  });
});
