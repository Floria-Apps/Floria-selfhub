import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';

export function SettingsPanel({
  id,
  title,
  icon,
  children,
}: {
  id: string;
  title: string;
  icon: string;
  children: ReactNode;
}) {
  return (
    <section
      id={`settings-panel-${id}`}
      aria-labelledby={`${id}-title`}
      className="bg-surface-container shadow-elevation-1 min-w-0 scroll-mt-18 overflow-hidden rounded-3xl"
    >
      <header className="border-outline-variant/50 flex items-center gap-3 border-b px-5 py-4">
        <Icon icon={icon} size={22} className="text-primary shrink-0" aria-hidden="true" />
        <h2 id={`${id}-title`} className="text-title-large min-w-0 font-medium wrap-break-word">
          {title}
        </h2>
      </header>
      <div className="min-w-0 px-4 py-4 sm:px-6 sm:py-5">{children}</div>
    </section>
  );
}
