import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ServiceStatus } from '../ServiceStatus';

describe('ServiceStatus', () => {
  it('renders the state label when not paused', () => {
    render(<ServiceStatus state="ok" labels={{ ok: 'Online' }} />);
    expect(screen.getByText('Online')).toBeInTheDocument();
  });

  it('renders paused label when paused', () => {
    render(<ServiceStatus state="ok" paused labels={{ paused: 'Paused' }} />);
    expect(screen.getByText('Paused')).toBeInTheDocument();
  });

  it('hides label when showLabel is false', () => {
    const { container } = render(
      <ServiceStatus state="ok" showLabel={false} labels={{ ok: 'Online' }} />
    );
    expect(container.textContent).not.toContain('Online');
  });
});
