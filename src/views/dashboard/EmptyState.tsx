import { memo } from 'react';
import { AppButton } from '@/components/ui';
import type { Translate } from '@/views/shared/types';
import { Icon } from '@/components/ui/icon';

interface EmptyStateProps {
  t: Translate;
  showTips?: boolean;
  onAdd?: () => void;
}

export const EmptyState = memo(function EmptyState({ t, showTips, onAdd }: EmptyStateProps) {
  return (
    <main className="mx-auto flex min-h-full w-full max-w-md flex-col items-center justify-center gap-4 px-2 py-8 text-center sm:gap-5 sm:py-12">
      <span className="bg-surface-container-high text-on-surface grid size-16 place-items-center rounded-full sm:size-20">
        <Icon icon="material-symbols:dns-rounded" size={36} />
      </span>
      <div className="max-w-sm">
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          {t('home.emptyTitle')}
        </h1>
        <p className="text-on-surface-variant mt-2 text-sm sm:text-base">{t('home.emptyText')}</p>
      </div>
      <AppButton
        icon="material-symbols:add-rounded"
        onClick={onAdd}
        className="bg-primary text-on-primary min-h-12 w-full max-w-sm sm:w-auto"
      >
        {t('service.add')}
      </AppButton>
      {showTips && (
        <p className="text-on-surface-variant max-w-sm text-sm">{t('home.onboardingSummary')}</p>
      )}
    </main>
  );
});
