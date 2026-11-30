import React, { type ReactNode } from 'react';

export function SettingRow({
  title,
  description,
  divider = false,
  children,
}: {
  title: string;
  description?: string;
  divider?: boolean;
  children?: ReactNode;
}) {
  return (
    <div>
      <div className="grid min-w-0 grid-cols-1 gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,55%)] sm:items-center sm:gap-6">
        <div className="min-w-0">
          <p className="font-medium wrap-break-word">{title}</p>
          {description && (
            <p className="text-on-surface-variant mt-0.5 text-sm wrap-break-word">{description}</p>
          )}
        </div>
        <div className="flex max-w-full min-w-0 items-center gap-2 sm:justify-self-end">
          {children}
        </div>
      </div>
      {divider && <hr className="border-outline-variant/60" />}
    </div>
  );
}
