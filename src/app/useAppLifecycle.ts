import { useEffect } from 'react';

import { t, locale } from '@/lib/i18n';
import { useServices } from '@/stores/services';
import { useSnapshots } from '@/stores/snapshots';
import { useTabs } from '@/stores/tabs';
import { useUi } from '@/stores/ui';

export function useAppLifecycle() {
  useEffect(() => {
    let cancelled = false;
    const initialize = async () => {
      try {
        await useUi.getState().load();
        if (cancelled) return;
        document.documentElement.lang = locale.value;
        await useServices.getState().load();
        if (cancelled) return;
        await useTabs.getState().restore();
        if (cancelled) return;
        await useSnapshots.getState().start();
      } catch {
        if (!cancelled) useUi.getState().showToast(t('err.storageRead'), 'error');
      }
    };
    void initialize();

    const onKey = (event: KeyboardEvent) => {
      const modifier = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const currentTabs = useTabs.getState();
      const currentUi = useUi.getState();
      if (modifier && key === 't') {
        event.preventDefault();
        currentTabs.openNewTab();
      } else if (modifier && key === 'w') {
        event.preventDefault();
        currentTabs.close(currentTabs.activeId);
      } else if (modifier && key === 'b' && currentTabs.activeService) {
        event.preventDefault();
        currentTabs.togglePanel();
      } else if (modifier && (key === 'l' || key === 'k')) {
        event.preventDefault();
        currentUi.focusOmnibox();
      } else if (modifier && event.key === ',') {
        event.preventDefault();
        currentTabs.openSettings();
      } else if (event.altKey && event.key === 'ArrowLeft') currentTabs.back();
      else if (event.altKey && event.key === 'ArrowRight') currentTabs.forward();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelled = true;
      useSnapshots.getState().stop();
      window.removeEventListener('keydown', onKey);
    };
  }, []);
}
