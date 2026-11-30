import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FilterChips } from '../FilterChips';

describe('FilterChips', () => {
  it('calls onChange with the clicked value (single mode)', () => {
    const onChange = vi.fn();
    render(
      <FilterChips
        options={[{ value: 'ok', label: 'Online', count: 3 }]}
        modelValue="all"
        onChange={onChange}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Online/i }));
    expect(onChange).toHaveBeenCalledWith('ok');
  });

  it('marks the selected chip as pressed', () => {
    render(
      <FilterChips
        options={[{ value: 'ok', label: 'Online' }]}
        modelValue="ok"
        onChange={() => {}}
      />
    );
    expect(screen.getByRole('button', { name: /Online/i })).toHaveAttribute('aria-pressed', 'true');
  });
});
