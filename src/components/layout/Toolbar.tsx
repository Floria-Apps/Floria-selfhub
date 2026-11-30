import { useEffect, useRef, useState } from 'react';
import { isTauri } from '@/lib/transport';
import type { Service, Translate } from '@/views/shared/types';
import Omnibox from './Omnibox';
import { AppIconButton } from '@/components/ui';
import { cn } from '@/lib/m3e/cn';

export default function Toolbar({
  services,
  current,
  settings,
  hideAddresses,
  focusTick,
  canBack,
  canForward,
  loading,
  panelOpen,
  t,
  onBack,
  onForward,
  onRefresh,
  onOpenService,
  onAdd,
  onNewTab,
  onSettings,
  onTogglePanel,
}: {
  services: Service[];
  current?: Service;
  settings: boolean;
  hideAddresses: boolean;
  focusTick: number;
  canBack: boolean;
  canForward: boolean;
  loading: boolean;
  panelOpen: boolean;
  t: Translate;
  onBack: () => void;
  onForward: () => void;
  onRefresh: () => void;
  onOpenService: (id: string) => void;
  onAdd: () => void;
  onNewTab: () => void;
  onSettings: () => void;
  onTogglePanel: () => void;
}) {
  const toolbar = useRef<HTMLElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const element = toolbar.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setCompact((entry?.contentRect.width ?? 0) < 720)
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  async function openExternal() {
    if (!current?.baseUrl) return;
    if (isTauri()) {
      const { openUrl } = await import('@tauri-apps/plugin-opener');
      await openUrl(current.baseUrl);
    } else window.open(current.baseUrl, '_blank', 'noopener,noreferrer');
  }
  const size = compact ? 'small' : 'medium';
  return (
    <header
      ref={toolbar}
      data-tauri-drag-region
      className={cn(
        'app-toolbar bg-surface relative z-20 flex h-16 shrink-0 items-center gap-1 rounded-[28px] px-3 transition-colors duration-500',
        compact && 'is-compact'
      )}
    >
      <AppIconButton
        size={size}
        shape="rounded"
        width="default"
        icon="material-symbols:arrow-back-rounded"
        filledIcon="material-symbols:arrow-back-rounded"
        label={t('nav.back')}
        disabled={!canBack}
        onClick={onBack}
      />
      <AppIconButton
        size={size}
        shape="rounded"
        width="default"
        icon="material-symbols:arrow-forward-rounded"
        filledIcon="material-symbols:arrow-forward-rounded"
        label={t('nav.forward')}
        disabled={!canForward}
        onClick={onForward}
      />
      <AppIconButton
        size={size}
        shape="rounded"
        width="default"
        icon="material-symbols:refresh-outline-rounded"
        filledIcon="material-symbols:refresh-rounded"
        label={t('nav.refresh')}
        loading={loading}
        onClick={onRefresh}
      />
      <div className="toolbar-omnibox mx-1 flex min-w-0 flex-1 justify-center">
        <Omnibox
          services={services}
          current={current}
          settings={settings}
          hideAddresses={hideAddresses}
          focusTick={focusTick}
          t={t}
          onOpen={onOpenService}
          onAdd={onAdd}
          onNewTab={onNewTab}
          onSettings={onSettings}
        />
      </div>
      <AppIconButton
        size={size}
        shape="rounded"
        width="default"
        icon="material-symbols:open-in-new-rounded"
        filledIcon="material-symbols:open-in-new-rounded"
        label={t('nav.external')}
        disabled={!current}
        onClick={() => void openExternal()}
      />
      <AppIconButton
        size={size}
        shape="rounded"
        width="default"
        icon="material-symbols:right-panel-open-outline-rounded"
        filledIcon="material-symbols:right-panel-open-rounded"
        label={t('nav.panel')}
        variant={panelOpen && current ? 'tonal' : 'standard'}
        pressed={!!current && panelOpen}
        disabled={!current}
        onClick={onTogglePanel}
      />
    </header>
  );
}
