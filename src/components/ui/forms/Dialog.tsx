import React, { type ReactNode, useId, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/m3e/cn';
import { AppButton } from '../primitives/AppButton';

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  children: ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  closeOnOverlayClick?: boolean;
  closeOnEscape?: boolean;
}

const maxWidthClasses = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  full: 'max-w-[90vw]',
};

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  maxWidth = 'md',
  closeOnOverlayClick = true,
  closeOnEscape = true,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  const handleClose = useCallback(() => {
    onOpenChange(false);
  }, [onOpenChange]);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDialogElement>) => {
      if (event.key === 'Escape' && closeOnEscape) {
        handleClose();
      }
      if (event.key === 'Tab') {
        const focusableElements = dialogRef.current?.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusableElements && focusableElements.length > 0) {
          const firstElement = focusableElements[0];
          const lastElement = focusableElements[focusableElements.length - 1];
          if (event.shiftKey && document.activeElement === firstElement) {
            event.preventDefault();
            lastElement.focus();
          } else if (!event.shiftKey && document.activeElement === lastElement) {
            event.preventDefault();
            firstElement.focus();
          }
        }
      }
    },
    [closeOnEscape, handleClose]
  );

  const handleOverlayClick = useCallback(
    (event: React.MouseEvent) => {
      if (closeOnOverlayClick && event.target === event.currentTarget) {
        handleClose();
      }
    },
    [closeOnOverlayClick, handleClose]
  );

  useEffect(() => {
    if (open) {
      previousActiveElement.current = document.activeElement as HTMLElement;
      document.body.style.overflow = 'hidden';
      dialogRef.current?.showModal();
      dialogRef.current?.focus();
    } else {
      document.body.style.overflow = '';
      dialogRef.current?.close();
      previousActiveElement.current?.focus();
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  if (!open) return null;

  const content = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-2 backdrop-blur-sm sm:p-4"
      onClick={handleOverlayClick}
      role="presentation"
    >
      <dialog
        ref={dialogRef}
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descriptionId : undefined}
        className={cn(
          'bg-surface-container-high text-on-surface shadow-elevation-3 border-outline-variant m-auto max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] rounded-2xl border sm:w-full',
          maxWidthClasses[maxWidth]
        )}
        onKeyDown={handleKeyDown}
      >
        {(title || description) && (
          <div className="border-outline-variant flex flex-col gap-1 border-b p-4 pb-3 sm:p-6 sm:pb-4">
            {title && (
              <h2 id={titleId} className="text-headline-small text-on-surface font-semibold">
                {title}
              </h2>
            )}
            {description && (
              <p id={descriptionId} className="text-body-medium text-on-surface-variant">
                {description}
              </p>
            )}
          </div>
        )}
        <div className="p-4 sm:p-6">{children}</div>
      </dialog>
    </div>
  );

  return createPortal(content, document.body);
}

interface AlertDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  variant?: 'default' | 'destructive';
}

export function AlertDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  onConfirm,
  variant = 'default',
}: AlertDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      maxWidth="sm"
    >
      <div className="flex justify-end gap-3 pt-2">
        <AppButton variant="text" onClick={() => onOpenChange(false)}>
          {cancelLabel}
        </AppButton>
        <AppButton
          variant={variant === 'destructive' ? 'filled' : 'filled'}
          className={variant === 'destructive' ? 'bg-error text-on-error hover:bg-error/90' : ''}
          onClick={() => {
            onConfirm();
            onOpenChange(false);
          }}
        >
          {confirmLabel}
        </AppButton>
      </div>
    </Dialog>
  );
}
