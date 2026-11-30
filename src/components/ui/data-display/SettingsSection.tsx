import React, { type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';

export function SettingsSection({
  id,
  title,
  icon,
  children,
}: {
  id: string;
  title: string;
  icon: string;
  children?: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="bg-surface-container text-on-surface scroll-mt-24 rounded-2xl p-4 sm:p-6"
    >
      <header className="mb-2 flex items-center gap-3">
        <span className="bg-primary-container text-on-primary-container grid size-10 shrink-0 place-items-center rounded-2xl">
          <Icon icon={icon} size={20} />
        </span>
        <h2 id={`${id}-title`} className="text-title-large tracking-tight">
          {title}
        </h2>
      </header>
      {children}
    </section>
  );
}
