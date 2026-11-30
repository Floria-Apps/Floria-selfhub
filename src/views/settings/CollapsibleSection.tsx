import React from 'react';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/m3e/cn';
import type { Translate } from '@/views/shared/types';

export function CollapsibleSection({
  id,
  title,
  icon,
  expanded,
  onToggle,
  children,
  searchQuery,
  t,
}: {
  id: string;
  title: string;
  icon: string;
  expanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  searchQuery: string;
  t: Translate;
}) {
  const hasContent = searchQuery.trim().length > 0;

  return (
    <section
      id={`settings-panel-${id}`}
      aria-labelledby={`${id}-title`}
      className="bg-surface-container shadow-elevation-1 min-w-0 scroll-mt-18 overflow-hidden rounded-4xl"
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={`settings-content-${id}`}
        className="hover:bg-surface-container-high focus-visible:focus-ring flex w-full min-w-0 items-center gap-3 p-4 text-left transition-colors duration-200 sm:p-6"
        onClick={onToggle}
      >
        <span className="bg-primary-container text-on-primary-container grid size-10 shrink-0 place-items-center rounded-2xl">
          <Icon icon={icon} size={20} />
        </span>
        <span
          id={`${id}-title`}
          role="heading"
          aria-level={2}
          className="text-title-large min-w-0 flex-1 tracking-tight wrap-break-word"
        >
          {title}
        </span>
        <Icon
          icon="material-symbols:expand-more-rounded"
          size={24}
          className={cn(
            'text-on-surface-variant transition-transform duration-200',
            expanded ? 'rotate-180' : ''
          )}
          aria-hidden="true"
        />
      </button>
      {expanded && (
        <div
          id={`settings-content-${id}`}
          className="animate-in slide-in-from-top-2 min-w-0 px-4 pb-4 duration-200 motion-reduce:animate-none sm:px-6 sm:pb-6"
        >
          {children}
        </div>
      )}
      {!expanded && hasContent && (
        <div className="text-on-surface-variant px-4 pb-2 text-sm wrap-break-word sm:px-6 sm:pb-2">
          {searchQuery ? t('settings.sectionCollapsedSearch') : t('settings.sectionCollapsed')}
        </div>
      )}
    </section>
  );
}
