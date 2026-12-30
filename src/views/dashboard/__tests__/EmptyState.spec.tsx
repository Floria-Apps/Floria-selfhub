import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { identityTranslate } from '@/views/shared/types';
import { EmptyState } from '../EmptyState';

describe('EmptyState', () => {
  it('keeps setup guidance concise and presents one main heading', () => {
    render(<EmptyState t={identityTranslate} showTips onAdd={vi.fn()} />);

    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByText('home.onboardingSummary')).toBeInTheDocument();
  });

  it('hides optional setup guidance when tips are disabled', () => {
    const onAdd = vi.fn();
    render(<EmptyState t={identityTranslate} showTips={false} onAdd={onAdd} />);

    expect(screen.queryByText('home.onboardingSummary')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'service.add' }));
    expect(onAdd).toHaveBeenCalledOnce();
  });
});
