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
    <div className="mx-auto flex max-w-md flex-col items-center gap-5 py-16 text-center">
      <span className="bg-surface-container-high text-on-surface grid size-24 place-items-center rounded-full text-[48px]">
        <Icon icon="material-symbols:dns-rounded" size={48} />
      </span>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{t('home.emptyTitle')}</h1>
        <p className="text-on-surface-variant mt-2">{t('home.emptyText')}</p>
      </div>
      {showTips && (
        <section className="bg-surface-container w-full rounded-3xl p-5 text-left">
          <h2 className="text-title-medium font-semibold">{t('home.onboardingTitle')}</h2>
          <ol className="text-on-surface-variant mt-3 flex flex-col gap-3 text-sm">
            {['home.onboardingChoose', 'home.onboardingCredentials', 'home.onboardingTest'].map(
              (key, i) => (
                <li key={key} className="flex gap-3">
                  <b className="text-primary">{i + 1}</b>
                  {t(key)}
                </li>
              )
            )}
          </ol>
        </section>
      )}
      <AppButton
        icon="material-symbols:add-rounded"
        onClick={onAdd}
        className="bg-primary text-on-primary"
      >
        {t('service.add')}
      </AppButton>
    </div>
  );
});
