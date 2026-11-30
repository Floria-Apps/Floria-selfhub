import React, { type ReactNode, forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/m3e/cn';

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  helperText?: string;
  error?: boolean;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  fullWidth?: boolean;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(
  (
    {
      label,
      helperText,
      error = false,
      leadingIcon,
      trailingIcon,
      fullWidth = true,
      className,
      id,
      ...props
    },
    ref
  ) => {
    const inputId = id || `textfield-${Math.random().toString(36).slice(2)}`;
    const helperId = `${inputId}-helper`;
    const errorId = `${inputId}-error`;

    return (
      <div className={cn('flex flex-col gap-1.5', fullWidth && 'w-full')}>
        {label && (
          <label htmlFor={inputId} className="text-label-large text-on-surface">
            {label}
          </label>
        )}
        <div className="relative">
          {leadingIcon && (
            <div className="text-on-surface-variant pointer-events-none absolute top-1/2 left-4 -translate-y-1/2">
              {leadingIcon}
            </div>
          )}
          <input
            ref={ref}
            id={inputId}
            className={cn(
              'bg-surface-container-highest text-body-large placeholder:text-on-surface-variant focus-visible:focus-ring min-h-12 w-full rounded-2xl px-4 py-2.5 transition-colors',
              'border-2',
              error ? 'border-error' : 'border-outline-variant',
              leadingIcon && 'pl-12',
              trailingIcon && 'pr-12',
              className
            )}
            aria-describedby={helperText ? helperId : error ? errorId : undefined}
            aria-invalid={error}
            {...props}
          />
          {trailingIcon && (
            <div className="text-on-surface-variant pointer-events-none absolute top-1/2 right-4 -translate-y-1/2">
              {trailingIcon}
            </div>
          )}
        </div>
        {error && props['aria-invalid'] && (
          <p id={errorId} className="text-body-small text-error" role="alert">
            {helperText}
          </p>
        )}
        {!error && helperText && (
          <p id={helperId} className="text-body-small text-on-surface-variant">
            {helperText}
          </p>
        )}
      </div>
    );
  }
);

TextField.displayName = 'TextField';

export interface TextareaProps extends Omit<
  React.TextareaHTMLAttributes<HTMLTextAreaElement>,
  'size'
> {
  label?: string;
  helperText?: string;
  error?: boolean;
  fullWidth?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, helperText, error = false, fullWidth = true, className, id, ...props }, ref) => {
    const textareaId = id || `textarea-${Math.random().toString(36).slice(2)}`;
    const helperId = `${textareaId}-helper`;
    const errorId = `${textareaId}-error`;

    return (
      <div className={cn('flex flex-col gap-1.5', fullWidth && 'w-full')}>
        {label && (
          <label htmlFor={textareaId} className="text-label-large text-on-surface">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={textareaId}
          className={cn(
            'bg-surface-container-highest text-body-large placeholder:text-on-surface-variant focus-visible:focus-ring min-h-[100px] w-full resize-none rounded-2xl px-4 py-3 transition-colors',
            'border-2',
            error ? 'border-error' : 'border-outline-variant',
            className
          )}
          aria-describedby={helperText ? helperId : error ? errorId : undefined}
          aria-invalid={error}
          {...props}
        />
        {error && props['aria-invalid'] && (
          <p id={errorId} className="text-body-small text-error" role="alert">
            {helperText}
          </p>
        )}
        {!error && helperText && (
          <p id={helperId} className="text-body-small text-on-surface-variant">
            {helperText}
          </p>
        )}
      </div>
    );
  }
);

Textarea.displayName = 'Textarea';
