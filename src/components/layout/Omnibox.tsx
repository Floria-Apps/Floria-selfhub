import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { AppIconButton, Dialog, Icon } from '@/components/ui';
import { Avatar } from '@/components/ui/primitives/Avatar';
import { cn } from '@/lib/m3e/cn';
import { Kbd } from '@/components/ui/primitives/Kbd';
import { hostOf } from '@/lib/address';
import { normalizeSearchText } from '@/lib/service';
import { displayName, type Service, type Translate } from '@/views/shared/types';

interface OmniboxProps {
  services: Service[];
  hideAddresses: boolean;
  focusTick: number;
  t: Translate;
  onOpen: (id: string) => void;
  onAdd: () => void;
  onNewTab: () => void;
  onSettings: () => void;
}

export default function Omnibox({
  services,
  hideAddresses,
  focusTick,
  t,
  onOpen,
  onAdd,
  onNewTab,
  onSettings,
}: OmniboxProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const focusTickRef = useRef(focusTick);

  const normalized = useMemo(() => normalizeSearchText(query.trim()), [query]);

  const matches = useMemo(
    () =>
      services.filter((service) => {
        const searchable = [
          service.name,
          service.alias,
          service.typeLabel,
          service.group,
          hideAddresses ? undefined : service.baseUrl,
        ]
          .filter((value): value is string => Boolean(value))
          .map(normalizeSearchText)
          .join(' ');
        return normalized
          .split(/\s+/)
          .filter(Boolean)
          .every((term) => searchable.includes(term));
      }),
    [services, normalized, hideAddresses]
  );

  const actions = useMemo(() => {
    const availableActions = [
      { id: 'add', icon: 'material-symbols:add-rounded', label: t('service.add'), run: onAdd },
      { id: 'tab', icon: 'material-symbols:tab-rounded', label: t('tab.new'), run: onNewTab },
      {
        id: 'settings',
        icon: 'material-symbols:settings-rounded',
        label: t('settings.title'),
        run: onSettings,
      },
    ];
    const matchingActions = availableActions.filter(
      (action) => !normalized || normalizeSearchText(action.label).includes(normalized)
    );
    if (!normalized || matches.length || matchingActions.length) return matchingActions;
    return availableActions.filter((action) => action.id === 'add');
  }, [matches.length, normalized, onAdd, onNewTab, onSettings, t]);

  const count = matches.length + actions.length;

  const shortcut = /Mac/i.test(navigator.platform) ? '⌘L' : 'Ctrl+L';

  useEffect(() => {
    if (focusTick > 0 && focusTick !== focusTickRef.current) {
      focusTickRef.current = focusTick;
      setOpen(true);
      setQuery('');
      setActive(0);
    }
  }, [focusTick]);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  const changeOpen = useCallback((next: boolean) => {
    setOpen(next);
    if (!next) {
      setQuery('');
      setActive(0);
    }
  }, []);

  const run = useCallback(
    (index: number) => {
      if (index < matches.length) onOpen(matches[index]!.id);
      else actions[index - matches.length]?.run();
      changeOpen(false);
    },
    [matches, actions, onOpen, changeOpen]
  );

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActive((value) => (count ? (value + 1) % count : 0));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActive((value) => (count ? (value - 1 + count) % count : 0));
      } else if (event.key === 'Enter' && count) {
        event.preventDefault();
        run(active);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        changeOpen(false);
      }
    },
    [count, active, run, changeOpen]
  );

  return (
    <>
      <AppIconButton
        icon="material-symbols:search-rounded"
        label={`${t('omni.aria')} (${shortcut})`}
        onClick={() => changeOpen(true)}
      />
      <Dialog open={open} onOpenChange={changeOpen} title={t('omni.aria')} maxWidth="md">
        <div className="flex flex-col gap-3">
          <label className="bg-surface-container-low focus-within:ring-primary flex min-w-0 items-center gap-2 rounded-xl px-3 py-2.5 focus-within:ring-2 sm:gap-3 sm:px-4 sm:py-3">
            <Icon
              icon="material-symbols:search-rounded"
              className="text-on-surface-variant shrink-0"
              size={20}
            />
            <input
              ref={input}
              role="combobox"
              aria-expanded={open}
              aria-controls="react-omnibox-options"
              aria-autocomplete="list"
              aria-activedescendant={open && count ? `react-omnibox-${active}` : undefined}
              aria-label={t('omni.aria')}
              value={query}
              placeholder={t('omni.placeholder')}
              className="text-body-large min-w-0 flex-1 bg-transparent outline-none"
              spellCheck={false}
              autoComplete="off"
              onFocus={() => setActive(0)}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
            />
            <Kbd className="hidden sm:inline-flex">Esc</Kbd>
          </label>
          {normalized && !matches.length && (
            <p role="status" className="text-body-small text-on-surface-variant px-1">
              {t('omni.none')}
            </p>
          )}
          <div
            id="react-omnibox-options"
            role="listbox"
            aria-label={t('omni.aria')}
            className="max-h-[min(28rem,calc(100dvh-12rem))] overflow-y-auto overscroll-contain"
          >
            {matches.length > 0 && (
              <div role="group" aria-labelledby="react-omnibox-services-label">
                <p
                  id="react-omnibox-services-label"
                  className="text-label-small text-on-surface-variant px-3 pt-2 pb-1"
                >
                  {t('omni.services')}
                </p>
                {matches.map((service, index) => {
                  const subtitle = [
                    service.alias ? service.name : undefined,
                    service.typeLabel,
                    service.group,
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <div
                      id={`react-omnibox-${index}`}
                      key={service.id}
                      role="option"
                      tabIndex={-1}
                      aria-selected={active === index}
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => run(index)}
                      className={cn(
                        'state-layer flex min-h-12 w-full cursor-pointer items-center gap-2 rounded-xl px-2 py-2 text-left transition-colors sm:gap-3 sm:px-3',
                        active === index && 'bg-secondary-container text-on-secondary-container'
                      )}
                    >
                      <Avatar
                        src={service.logo}
                        alt={displayName(service)}
                        fallback={displayName(service)}
                        size="sm"
                        rounded
                      />
                      <span className="text-title-small min-w-0 flex-1 truncate font-medium">
                        {displayName(service)}
                        <small className="text-body-small text-on-surface-variant block truncate font-normal">
                          {subtitle}
                        </small>
                      </span>
                      {!hideAddresses && (
                        <span className="text-label-small text-on-surface-variant hidden max-w-40 truncate md:block">
                          {hostOf(service.baseUrl)}
                        </span>
                      )}
                      <span className="sr-only">
                        {t(
                          service.monitoringPaused
                            ? 'settings.monitoringPaused'
                            : `state.${service.health}`
                        )}
                      </span>
                      <span
                        className={cn(
                          'size-2.5 shrink-0 rounded-full transition-colors',
                          service.health === 'ok' && !service.monitoringPaused && 'bg-ok',
                          service.health === 'warn' && !service.monitoringPaused && 'bg-warn',
                          service.health === 'bad' && !service.monitoringPaused && 'bg-bad',
                          (service.health === 'loading' || service.monitoringPaused) &&
                            'bg-outline',
                          service.health === 'loading' && 'animate-pulse'
                        )}
                      />
                    </div>
                  );
                })}
              </div>
            )}
            {actions.length > 0 && (
              <div role="group" aria-labelledby="react-omnibox-actions-label">
                <p
                  id="react-omnibox-actions-label"
                  className="text-label-small text-on-surface-variant px-3 pt-3 pb-1"
                >
                  {t('omni.actions')}
                </p>
                {actions.map((action, index) => {
                  const activeIndex = matches.length + index;
                  return (
                    <div
                      id={`react-omnibox-${activeIndex}`}
                      key={action.id}
                      role="option"
                      tabIndex={-1}
                      aria-selected={active === activeIndex}
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => setActive(activeIndex)}
                      onClick={() => run(activeIndex)}
                      className={cn(
                        'state-layer text-body-medium flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors',
                        active === activeIndex &&
                          'bg-secondary-container text-on-secondary-container'
                      )}
                    >
                      <span className="bg-primary-container text-on-primary-container grid size-8 shrink-0 place-items-center rounded-full">
                        <Icon icon={action.icon} size={18} />
                      </span>
                      {action.label}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          {!services.length && !query && (
            <p role="status" className="text-body-small text-on-surface-variant px-1">
              {t('settings.servicesEmpty')}
            </p>
          )}
        </div>
      </Dialog>
    </>
  );
}
