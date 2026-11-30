import React, { useState, useCallback, createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/m3e/cn';
import { Icon } from '@/components/ui/icon';
import { AppButton } from '../primitives/AppButton';

type ToastVariant = 'default' | 'success' | 'error' | 'warning' | 'info';

interface Toast {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  duration?: number;
  action?: { label: string; onClick: () => void };
}

interface ToastContextValue {
  toasts: Toast[];
  addToast: (toast: Omit<Toast, 'id'>) => string;
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within a ToastProvider');
  return context;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = Math.random().toString(36).slice(2);
    const newToast = { ...toast, id };
    setToasts((prev) => [...prev, newToast]);
    return id;
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toasts, addToast, removeToast }}>
      {children}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </ToastContext.Provider>
  );
}

const variantIcons: Record<ToastVariant, string> = {
  default: 'material-symbols:info-rounded',
  success: 'material-symbols:check-circle-rounded',
  error: 'material-symbols:error-rounded',
  warning: 'material-symbols:warning-rounded',
  info: 'material-symbols:info-rounded',
};

const variantClasses: Record<ToastVariant, string> = {
  default: 'bg-surface-container-high text-on-surface',
  success: 'bg-ok-container text-on-ok-container',
  error: 'bg-error-container text-on-error-container',
  warning: 'bg-warn-container text-on-warn-container',
  info: 'bg-primary-container text-on-primary-container',
};

function ToastContainer({ toasts, onRemove }: { toasts: Toast[]; onRemove: (id: string) => void }) {
  return createPortal(
    <div
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onRemove={onRemove} />
      ))}
    </div>,
    document.body
  );
}

function ToastItem({ toast, onRemove }: { toast: Toast; onRemove: (id: string) => void }) {
  React.useEffect(() => {
    if (toast.duration !== 0) {
      const timer = setTimeout(() => onRemove(toast.id), toast.duration ?? 5000);
      return () => clearTimeout(timer);
    }
  }, [toast, onRemove]);

  return (
    <div
      className={cn(
        'shadow-elevation-2 border-outline-variant animate-in slide-in-from-right pointer-events-auto flex max-w-md min-w-[300px] items-start gap-3 rounded-2xl border px-4 py-3 duration-200',
        variantClasses[toast.variant]
      )}
      role="alert"
    >
      <Icon icon={variantIcons[toast.variant]} size={24} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-label-large font-medium">{toast.title}</p>
        {toast.description && (
          <p className="text-body-small mt-0.5 opacity-90">{toast.description}</p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {toast.action && (
          <AppButton
            variant="text"
            size="small"
            onClick={() => {
              toast.action!.onClick();
              onRemove(toast.id);
            }}
          >
            {toast.action.label}
          </AppButton>
        )}
        <button
          type="button"
          className="rounded-full p-1 transition-colors hover:bg-black/10"
          onClick={() => onRemove(toast.id)}
          aria-label="Fechar"
        >
          <Icon icon="material-symbols:close-rounded" size={18} />
        </button>
      </div>
    </div>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function toast(title: string, options?: Partial<Toast>) {
  return { title, ...options };
}
