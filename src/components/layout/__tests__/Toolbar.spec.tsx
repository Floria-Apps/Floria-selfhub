import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { identityTranslate } from '@/views/shared/types';
import Toolbar from '../Toolbar';

describe('Toolbar', () => {
  it('keeps search on demand and removes the refresh button from the top bar', () => {
    render(
      <Toolbar
        services={[]}
        pageTitle="tab.home"
        hideAddresses={false}
        focusTick={0}
        canBack={false}
        canForward={false}
        navigationOpen={false}
        panelOpen={false}
        t={identityTranslate}
        onBack={vi.fn()}
        onForward={vi.fn()}
        onToggleNavigation={vi.fn()}
        onOpenService={vi.fn()}
        onAdd={vi.fn()}
        onNewTab={vi.fn()}
        onSettings={vi.fn()}
        onTogglePanel={vi.fn()}
      />
    );

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'nav.refresh' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'omni.aria (Ctrl+L)' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'omni.aria' })).toBeInTheDocument();
  });
});
