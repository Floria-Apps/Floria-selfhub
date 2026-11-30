import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Icon } from '@/components/ui/icon';
import { Avatar } from '@/components/ui/primitives/Avatar';
import { cn } from '@/lib/m3e/cn';
import { Kbd } from '@/components/ui/primitives/Kbd';
import { META } from '@/services/registry';
import { hostOf } from '@/lib/address';
import { normalizeSearchText } from '@/lib/service';
import type { Service, Translate } from '@/views/shared/types';

interface OmniboxProps {
  services: Service[];
  current?: Service;
  settings: boolean;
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
  current,
  settings,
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

  const actions = useMemo(
    () =>
      [
        { id: 'add', icon: 'material-symbols:add-rounded', label: t('service.add'), run: onAdd },
        { id: 'tab', icon: 'material-symbols:tab-rounded', label: t('tab.new'), run: onNewTab },
        {
          id: 'settings',
          icon: 'material-symbols:settings-rounded',
          label: t('settings.title'),
          run: onSettings,
        },
      ].filter((action) => !normalized || normalizeSearchText(action.label).includes(normalized)),
    [normalized, onAdd, onNewTab, onSettings, t]
  );

  const count = matches.length + actions.length;

  const closedValue = useMemo(
    () =>
      current
        ? hideAddresses
          ? current.name
          : `${current.name} · ${hostOf(current.baseUrl)}`
        : settings
          ? t('settings.title')
          : '',
    [current, hideAddresses, settings, t]
  );

  const shortcut = /Mac/i.test(navigator.platform) ? '⌘L' : 'Ctrl+L';

  useEffect(() => {
    if (focusTick > 0 && focusTick !== focusTickRef.current) {
      focusTickRef.current = focusTick;
      setOpen(true);
      setQuery('');
      setActive(0);
      input.current?.focus();
    }
  }, [focusTick]);

  const run = useCallback(
    (index: number) => {
      if (index < matches.length) onOpen(matches[index]!.id);
      else actions[index - matches.length]?.run();
      setOpen(false);
      setQuery('');
      setActive(0);
      input.current?.blur();
    },
    [matches, actions, onOpen]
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
        setOpen(false);
        setQuery('');
        input.current?.blur();
      }
    },
    [count, active, run]
  );

  const getCurrentIcon = useCallback(() => {
    if (open) return 'material-symbols:search-rounded';
    if (current) return META[current.type as keyof typeof META].icon;
    if (settings) return 'material-symbols:settings-rounded';
    return 'material-symbols:search-rounded';
  }, [open, current, settings]);

  return (
    <div className="relative mx-1 min-w-0 flex-1">
      <label
        className={cn(
          'bg-surface-container focus-within-ring flex h-11 min-w-0 items-center gap-3 rounded-full px-4',
          'focus-visible:ring-primary focus-visible:ring-2 focus-visible:outline-none'
        )}
      >
        <Icon icon={getCurrentIcon()} className="text-on-surface-variant shrink-0" size={20} />
        <input
          ref={input}
          role="combobox"
          aria-expanded={open}
          aria-controls="react-omnibox-options"
          aria-autocomplete="list"
          aria-activedescendant={open && count ? `react-omnibox-${active}` : undefined}
          aria-label={t('omni.aria')}
          value={open ? query : closedValue}
          readOnly={!open}
          placeholder={open || (!current && !settings) ? t('omni.placeholder') : ''}
          className={cn(
            'min-w-0 flex-1 bg-transparent text-sm outline-none',
            'placeholder-opacity-50'
          )}
          spellCheck={false}
          autoComplete="off"
          onFocus={() => {
            setOpen(true);
            setActive(0);
          }}
          onBlur={() => {
            setTimeout(() => {
              setOpen(false);
              setQuery('');
              setActive(0);
            }, 100);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        <Kbd>{open ? 'Esc' : shortcut}</Kbd>
      </label>
      {open && (
        <div
          id="react-omnibox-options"
          role="listbox"
          className={cn(
            'bg-surface-container-high absolute top-[calc(100%+8px)] right-0 left-0 z-40 max-h-[min(28rem,calc(100vh-7rem))] overflow-y-auto rounded-3xl p-2 shadow-xl',
            'focus-visible:ring-primary'
          )}
        >
          {matches.length > 0 && (
            <>
              <p
                className={cn(
                  'text-on-surface-variant px-3 pt-2 pb-1 text-xs font-medium tracking-wide uppercase'
                )}
              >
                {t('omni.services')}
              </p>
              {matches.map((service, index) => (
                <button
                  type="button"
                  id={`react-omnibox-${index}`}
                  key={service.id}
                  role="option"
                  aria-selected={active === index}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => run(index)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left',
                    'transition-colors',
                    'hover:bg-surface-container',
                    active === index && 'bg-secondary-container text-on-secondary-container'
                  )}
                >
                  <Avatar
                    src={service.logo}
                    alt={service.name}
                    fallback={service.icon}
                    size="sm"
                    rounded
                  />
                  <span className={cn('min-w-0 flex-1 truncate', 'text-sm', 'font-medium')}>
                    {service.name}
                    <small
                      className={cn('text-on-surface-variant', 'block', 'truncate', 'font-normal')}
                    >
                      {[service.typeLabel, service.group].filter(Boolean).join(' · ')}
                    </small>
                  </span>
                  {!hideAddresses && (
                    <span
                      className={cn('text-on-surface-variant', 'max-w-40', 'truncate', 'text-xs')}
                    >
                      {hostOf(service.baseUrl)}
                    </span>
                  )}
                  <span
                    className={cn(
                      'size-2.5 shrink-0 rounded-full transition-colors',
                      service.health === 'ok' && 'bg-ok',
                      service.health === 'warn' && 'bg-warn',
                      service.health === 'bad' && 'bg-bad',
                      service.health === 'loading' && 'bg-outline animate-pulse',
                      !service.health && 'bg-outline'
                    )}
                  />
                </button>
              ))}
            </>
          )}
          {actions.length > 0 && (
            <>
              <p
                className={cn(
                  'text-on-surface-variant px-3 pt-3 pb-1 text-xs font-medium tracking-wide uppercase'
                )}
              >
                {t('omni.actions')}
              </p>
              {actions.map((action, index) => {
                const activeIndex = matches.length + index;
                return (
                  <button
                    id={`react-omnibox-${activeIndex}`}
                    key={action.id}
                    role="option"
                    aria-selected={active === activeIndex}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActive(activeIndex)}
                    onClick={() => run(activeIndex)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm',
                      'transition-colors',
                      'hover:bg-surface-container',
                      active === activeIndex && 'bg-secondary-container text-on-secondary-container'
                    )}
                  >
                    <Avatar
                      fallback={action.icon}
                      size="sm"
                      className={cn('bg-primary-container text-on-primary-container')}
                    />
                    {action.label}
                  </button>
                );
              })}
            </>
          )}
          {!matches.length && !actions.length && (
            <p role="status" className={cn('text-on-surface-variant', 'px-3', 'py-4', 'text-sm')}>
              {t('omni.none')}
            </p>
          )}
          {!services.length && !query && (
            <p role="status" className={cn('text-on-surface-variant', 'px-3', 'py-3', 'text-sm')}>
              {t('settings.servicesEmpty')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
