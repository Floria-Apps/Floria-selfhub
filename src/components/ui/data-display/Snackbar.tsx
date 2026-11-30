import React from 'react';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/m3e/cn';

interface SnackbarProps {
  toast: { text: string; kind: 'ok' | 'error' } | null;
  onClose: () => void;
}

export function Snackbar({ toast, onClose }: SnackbarProps) {
  if (!toast) return null;

  const isError = toast.kind === 'error';

  return (
    <div
      className={cn(
        'animate-in slide-in-from-bottom-2 fixed right-4 bottom-4 left-4 z-50',
        'sm:right-4 sm:left-auto sm:max-w-md'
      )}
      role="alert"
      aria-live={isError ? 'assertive' : 'polite'}
    >
      <div
        className={cn(
          'shadow-elevation-2 flex items-center gap-3 rounded-2xl border p-3',
          isError
            ? 'bg-error-container text-on-error-container border-error/20'
            : 'bg-ok-container text-on-ok-container border-ok/20'
        )}
      >
        <Icon
          icon={
            isError ? 'material-symbols:error-rounded' : 'material-symbols:check-circle-rounded'
          }
          size={20}
          className="shrink-0"
        />
        <p className="text-body-medium flex-1">{toast.text}</p>
        <button
          type="button"
          className={cn(
            'state-layer focus-visible:focus-ring shrink-0 rounded-full p-1 transition-colors'
          )}
          onClick={onClose}
          aria-label="Fechar"
        >
          <Icon icon="material-symbols:close-rounded" size={18} />
        </button>
      </div>
    </div>
  );
}
