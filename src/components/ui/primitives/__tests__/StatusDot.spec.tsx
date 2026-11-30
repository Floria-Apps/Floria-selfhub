import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatusDot } from '../StatusDot';

describe('StatusDot', () => {
  it('renders with state color class', () => {
    const { container } = render(<StatusDot state="ok" decorative />);
    expect(container.querySelector('.bg-ok')).toBeInTheDocument();
  });

  it('shows paused color when paused', () => {
    const { container } = render(<StatusDot state="paused" decorative />);
    expect(container.querySelector('.bg-outline-variant')).toBeInTheDocument();
  });

  it('sets aria-label when not decorative', () => {
    render(<StatusDot state="bad" label="Down" />);
    expect(screen.getByRole('img', { name: 'Down' })).toBeInTheDocument();
  });
});
