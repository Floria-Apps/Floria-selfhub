import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { identityTranslate } from '@/views/shared/types';
import TabSidebar from '../TabSidebar';

describe('TabSidebar', () => {
  it('opens as an accessible mobile drawer and closes on Escape', () => {
    const onClose = vi.fn();
    render(
      <TabSidebar
        tabs={[{ id: 'home', serviceId: null, panelOpen: false, panelSize: 58 }]}
        services={[]}
        groups={[]}
        activeId="home"
        mobileOpen
        settings={false}
        t={identityTranslate}
        onActivate={vi.fn()}
        onRemoveTab={vi.fn()}
        onNewTab={vi.fn()}
        onSettings={vi.fn()}
        onClose={onClose}
        onMoveService={vi.fn()}
        onMoveServiceBefore={vi.fn()}
        onMoveTabBefore={vi.fn()}
        onOrganize={vi.fn()}
      />
    );

    const drawer = screen.getByRole('dialog', { name: 'tab.list' });
    expect(drawer).toHaveAttribute('aria-modal', 'true');
    expect(within(drawer).getByRole('button', { name: 'common.close' })).toHaveFocus();
    expect(within(drawer).queryByRole('button', { name: 'tab.organize' })).not.toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('shows the reorder action when there are multiple tabs', () => {
    render(
      <TabSidebar
        tabs={[
          { id: 'home', serviceId: null, panelOpen: false, panelSize: 58 },
          { id: 'second', serviceId: null, panelOpen: false, panelSize: 58 },
        ]}
        services={[]}
        groups={[]}
        activeId="home"
        mobileOpen={false}
        settings={false}
        t={identityTranslate}
        onActivate={vi.fn()}
        onRemoveTab={vi.fn()}
        onNewTab={vi.fn()}
        onSettings={vi.fn()}
        onClose={vi.fn()}
        onMoveService={vi.fn()}
        onMoveServiceBefore={vi.fn()}
        onMoveTabBefore={vi.fn()}
        onOrganize={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: 'tab.organize' })).toBeInTheDocument();
  });
});
