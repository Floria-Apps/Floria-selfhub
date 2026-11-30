import React, { useId, type ReactNode } from 'react';
import { AppButton } from '../primitives/AppButton';

export function ConfirmDialog({
  title,
  message = '',
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  loading = false,
  dismissible = true,
  children,
  onOpenChange,
  onConfirm,
  onCancel,
}: {
  title: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  loading?: boolean;
  dismissible?: boolean;
  children?: ReactNode;
  onOpenChange?: (open: boolean) => void;
  onConfirm?: () => void;
  onCancel?: () => void;
}) {
  const titleId = useId();
  const cancel = () => {
    if (!loading) {
      onCancel?.();
      onOpenChange?.(false);
    }
  };
  return (
    <div
      className="bg-scrim/40 fixed inset-0 z-50 grid place-items-center p-4"
      onMouseDown={(event) => {
        if (dismissible && event.target === event.currentTarget) cancel();
      }}
    >
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="bg-surface-container-high text-on-surface shadow-elevation-3 border-outline-variant w-full max-w-md rounded-2xl border p-6"
      >
        <h2 id={titleId} className="text-headline-small">
          {title}
        </h2>
        <div className="text-body-medium text-on-surface-variant py-4">{children ?? message}</div>
        <div className="flex justify-end gap-2">
          <AppButton variant="text" onClick={cancel} disabled={loading}>
            {cancelText}
          </AppButton>
          <AppButton variant="filled" onClick={() => !loading && onConfirm?.()} loading={loading}>
            {confirmText}
          </AppButton>
        </div>
      </section>
    </div>
  );
}
