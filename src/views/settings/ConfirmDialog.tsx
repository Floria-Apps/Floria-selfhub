import { ActionButton, type Translate } from '@/views/shared/types';

type ConfirmDialogProps = {
  confirm: string | null;
  services: { id: string; name: string }[];
  t: Translate;
  onCancel: () => void;
  onConfirm: (id: string) => void;
};

export function ConfirmDialog({ confirm, services, t, onCancel, onConfirm }: ConfirmDialogProps) {
  if (!confirm) return null;

  const isAll = confirm === 'all';
  const service = services.find((s) => s.id === confirm);

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        className="bg-surface-container-high w-full max-w-md rounded-3xl p-6"
      >
        <h2 className="text-xl font-semibold">
          {t(isAll ? 'settings.removeAll' : 'common.remove')}
        </h2>
        <p className="text-on-surface-variant my-4">
          {isAll ? t('settings.removeAllDesc') : (service?.name ?? '')}
        </p>
        <div className="flex justify-end gap-2">
          <ActionButton onClick={onCancel}>{t('common.cancel')}</ActionButton>
          <ActionButton
            className="bg-error-container text-on-error-container"
            onClick={() => {
              onConfirm(confirm);
              onCancel();
            }}
          >
            {t('common.confirm')}
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
