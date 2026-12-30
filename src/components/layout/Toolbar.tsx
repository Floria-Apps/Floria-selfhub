import { isTauri } from '@/lib/transport';
import type { Service, Translate } from '@/views/shared/types';
import Omnibox from './Omnibox';
import { AppIconButton } from '@/components/ui';

export default function Toolbar({
  services,
  current,
  pageTitle,
  hideAddresses,
  focusTick,
  canBack,
  canForward,
  navigationOpen,
  panelOpen,
  t,
  onBack,
  onForward,
  onToggleNavigation,
  onOpenService,
  onAdd,
  onNewTab,
  onSettings,
  onTogglePanel,
}: {
  services: Service[];
  current?: Service;
  pageTitle: string;
  hideAddresses: boolean;
  focusTick: number;
  canBack: boolean;
  canForward: boolean;
  navigationOpen: boolean;
  panelOpen: boolean;
  t: Translate;
  onBack: () => void;
  onForward: () => void;
  onToggleNavigation: () => void;
  onOpenService: (id: string) => void;
  onAdd: () => void;
  onNewTab: () => void;
  onSettings: () => void;
  onTogglePanel: () => void;
}) {
  async function openExternal() {
    if (!current?.baseUrl) return;
    if (isTauri()) {
      const { openUrl } = await import('@tauri-apps/plugin-opener');
      await openUrl(current.baseUrl);
    } else window.open(current.baseUrl, '_blank', 'noopener,noreferrer');
  }

  return (
    <header
      data-tauri-drag-region
      className="app-toolbar bg-surface-container-low relative z-20 flex h-14 shrink-0 items-center gap-1 px-2"
    >
      <AppIconButton
        size="small"
        className="md:hidden"
        icon={navigationOpen ? 'material-symbols:close-rounded' : 'material-symbols:menu-rounded'}
        label={navigationOpen ? t('common.close') : t('tab.list')}
        variant={navigationOpen ? 'tonal' : 'standard'}
        pressed={navigationOpen}
        onClick={onToggleNavigation}
      />
      {canBack && (
        <AppIconButton
          size="small"
          icon="material-symbols:arrow-back-rounded"
          label={t('nav.back')}
          onClick={onBack}
        />
      )}
      {canForward && (
        <AppIconButton
          size="small"
          icon="material-symbols:arrow-forward-rounded"
          label={t('nav.forward')}
          onClick={onForward}
        />
      )}
      <p className="text-title-medium min-w-0 flex-1 truncate px-2" data-tauri-drag-region>
        {pageTitle}
      </p>
      <div className="flex shrink-0 items-center">
        <Omnibox
          services={services}
          hideAddresses={hideAddresses}
          focusTick={focusTick}
          t={t}
          onOpen={onOpenService}
          onAdd={onAdd}
          onNewTab={onNewTab}
          onSettings={onSettings}
        />
      </div>
      {current && (
        <>
          <AppIconButton
            size="small"
            icon="material-symbols:open-in-new-rounded"
            label={t('nav.external')}
            onClick={() => void openExternal()}
          />
          <AppIconButton
            size="small"
            icon="material-symbols:right-panel-open-outline-rounded"
            filledIcon="material-symbols:right-panel-open-rounded"
            label={t('nav.panel')}
            variant={panelOpen ? 'tonal' : 'standard'}
            pressed={panelOpen}
            onClick={onTogglePanel}
          />
        </>
      )}
    </header>
  );
}
