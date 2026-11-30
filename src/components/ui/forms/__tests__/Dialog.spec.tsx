import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Dialog } from '../Dialog';

describe('Dialog', () => {
  it('renders children when open', () => {
    render(
      <Dialog open onOpenChange={() => {}} title="Hello">
        <span>content</span>
      </Dialog>
    );
    expect(screen.getByText('content')).toBeInTheDocument();
    expect(screen.getByText('Hello')).toBeInTheDocument();
  });

  it('does not render when closed', () => {
    render(
      <Dialog open={false} onOpenChange={() => {}} title="Hello">
        <span>content</span>
      </Dialog>
    );
    expect(screen.queryByText('content')).not.toBeInTheDocument();
  });

  it('calls onOpenChange(false) on Escape', () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange} title="Hello">
        <span>content</span>
      </Dialog>
    );
    const dialog = screen.getByRole('dialog');
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
