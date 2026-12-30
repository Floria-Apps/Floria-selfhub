import { useEffect, useRef, useState } from 'react';
import type { Tab } from '@/stores/tabs';
import { SETTINGS_ID } from '@/stores/tabs';
import { Icon } from '@/components/ui/icon';
import { displayName, type Service, type Translate } from '@/views/shared/types';
import { StatusDot, AppIconButton, AppButton, Avatar, Badge } from '@/components/ui';
import { cn } from '@/lib/m3e/cn';
import { useUi } from '@/stores/ui';

type Row =
  | { kind: 'group'; id: string; label: string; group: string; count: number }
  | {
      kind: 'tab';
      id: string;
      tab: Tab;
      service?: Service;
      group: string;
      label: string;
      icon: string;
      color?: string;
    };

export default function TabSidebar({
  tabs,
  services,
  groups,
  activeId,
  mobileOpen,
  settings,
  t,
  onActivate,
  onRemoveTab,
  onNewTab,
  onSettings,
  onClose,
  onMoveService,
  onMoveServiceBefore,
  onMoveTabBefore,
  onOrganize,
}: {
  tabs: Tab[];
  services: Service[];
  groups: string[];
  activeId: string;
  mobileOpen: boolean;
  settings: boolean;
  t: Translate;
  onActivate: (id: string) => void;
  onRemoveTab: (id: string) => void;
  onNewTab: () => void;
  onSettings: () => void;
  onClose: () => void;
  onMoveService: (id: string, offset: -1 | 1) => void;
  onMoveServiceBefore: (id: string, targetId: string) => void;
  onMoveTabBefore: (id: string, targetId: string) => void;
  onOrganize: (id: string, group: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const monochrome = useUi((s) => s.monochromeServiceIcons);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const asideRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!mobileOpen) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    asideRef.current?.querySelector<HTMLButtonElement>('[data-mobile-sidebar-close]')?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = asideRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      if (previousFocusRef.current?.isConnected) previousFocusRef.current.focus();
    };
  }, [mobileOpen, onClose]);

  const byService = new Map(services.map((service) => [service.id, service]));
  const rows: Row[] = (() => {
    const serviceRows: Extract<Row, { kind: 'tab' }>[] = tabs.flatMap((tab) => {
      const service = tab.serviceId ? byService.get(tab.serviceId) : undefined;
      if (tab.serviceId && !service) return [];
      if (!service && tab.serviceId && tab.serviceId !== SETTINGS_ID) return [];
      const label = service
        ? displayName(service)
        : tab.serviceId === SETTINGS_ID
          ? t('settings.title')
          : t('tab.home');
      const group = service?.group?.trim() ?? (service ? '' : '\u0000tabs');
      return [
        {
          kind: 'tab' as const,
          id: tab.id,
          tab,
          service,
          group,
          label,
          icon:
            service?.icon ??
            (tab.serviceId === SETTINGS_ID
              ? 'material-symbols:settings-rounded'
              : 'material-symbols:grid-view-rounded'),
          color: service?.color,
        },
      ];
    });
    const output: Row[] = [];
    const serviceOrder = new Map(services.map((service, index) => [service.id, index]));
    const orderedServices = serviceRows
      .filter((row) => row.service)
      .sort(
        (a, b) =>
          (serviceOrder.get(a.service!.id) ?? Number.MAX_SAFE_INTEGER) -
          (serviceOrder.get(b.service!.id) ?? Number.MAX_SAFE_INTEGER)
      );
    const otherTabs = serviceRows.filter((row) => !row.service);
    const visibleGroups = [
      ...groups.filter((group) =>
        orderedServices.some((row) => row.group.toLowerCase() === group.toLowerCase())
      ),
      ...(orderedServices.some((row) => !row.group) ? [''] : []),
    ];
    for (const group of visibleGroups) {
      const groupServices = orderedServices.filter(
        (row) => row.group.toLowerCase() === group.toLowerCase() || (!group && !row.group)
      );
      output.push({
        kind: 'group',
        id: `group:${group}`,
        label: group || t('home.group.other'),
        group,
        count: groupServices.length,
      });
      output.push(...groupServices);
    }
    output.push(...otherTabs);
    return output;
  })();
  const tabRows = rows.filter((row): row is Extract<Row, { kind: 'tab' }> => row.kind === 'tab');
  const peersFor = (row: Extract<Row, { kind: 'tab' }>) =>
    tabRows.filter((peer) => peer.group.toLowerCase() === row.group.toLowerCase());
  const canMove = (row: Extract<Row, { kind: 'tab' }>, offset: -1 | 1) => {
    const peers = peersFor(row);
    return peers[peers.findIndex((peer) => peer.id === row.id) + offset] !== undefined;
  };
  const move = (row: Extract<Row, { kind: 'tab' }>, offset: -1 | 1) => {
    const peers = peersFor(row);
    const target = peers[peers.findIndex((peer) => peer.id === row.id) + offset];
    if (!target) return;
    if (row.service && target.service) onMoveService(row.service.id, offset);
    else onMoveTabBefore(offset < 0 ? row.id : target.id, offset < 0 ? target.id : row.id);
  };
  const dropService = (group: string, event: React.DragEvent) => {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain');
    if (id) {
      const source = byService.get(id);
      if (source && source.group?.trim().toLowerCase() === group.toLowerCase()) {
        setDragging(null);
        setDropTarget(null);
        return;
      }
    }
    onOrganize(id, group);
    setDragging(null);
    setDropTarget(null);
  };

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          className="bg-scrim/40 fixed inset-0 z-40 md:hidden"
          aria-label={t('common.close')}
          onClick={onClose}
        />
      )}
      <aside
        ref={asideRef}
        role={mobileOpen ? 'dialog' : undefined}
        aria-modal={mobileOpen || undefined}
        tabIndex={mobileOpen ? -1 : undefined}
        className={cn(
          'tab-sidebar bg-surface-container-low border-outline-variant/50 min-h-0 flex-col gap-1.5 rounded-lg border p-3 transition-colors duration-300',
          mobileOpen
            ? 'shadow-elevation-3 fixed inset-y-2 left-2 z-50 flex w-[calc(100vw-1rem)] max-w-[18rem] min-w-0 shrink-0 md:relative md:inset-auto md:z-auto md:w-[17rem] md:max-w-[17rem] md:min-w-[17rem] md:shadow-none'
            : 'hidden w-[17rem] max-w-[17rem] min-w-[17rem] shrink-0 md:flex'
        )}
        aria-label={t('tab.list')}
      >
        <div data-tauri-drag-region className="flex min-w-0 items-center gap-3 px-2 pt-2 pb-3">
          <span className="bg-surface-container-high grid size-10 shrink-0 place-items-center rounded-lg p-1.5">
            <img src="/floria-selfhub.png" alt="" className="size-full object-contain" />
          </span>
          <span className="text-title-medium min-w-0 flex-1 truncate font-semibold tracking-tight">
            Floria SelfHub
          </span>

          {tabs.length > 1 && (
            <AppIconButton
              size="medium"
              icon={
                editing
                  ? 'material-symbols:check-outline-rounded'
                  : 'material-symbols:reorder-outline-rounded'
              }
              filledIcon={
                editing ? 'material-symbols:check-rounded' : 'material-symbols:reorder-rounded'
              }
              label={t(editing ? 'tab.finishOrganizing' : 'tab.organize')}
              variant={editing ? 'tonal' : 'standard'}
              pressed={editing}
              onClick={() => setEditing((value) => !value)}
            />
          )}
          {mobileOpen && (
            <AppIconButton
              data-mobile-sidebar-close
              size="small"
              className="md:hidden"
              icon="material-symbols:close-rounded"
              label={t('common.close')}
              onClick={onClose}
            />
          )}
        </div>
        {editing && (
          <p
            className="bg-secondary-container text-on-secondary-container mx-1 mb-2 rounded-2xl p-3 text-xs leading-relaxed"
            role="note"
          >
            {t('tab.organizeHint')}
          </p>
        )}
        <nav
          className="flex min-h-0 flex-1 scrollbar-none flex-col gap-1 overflow-y-auto pr-0.5"
          role="tablist"
          aria-orientation="vertical"
        >
          {rows.map((row) =>
            row.kind === 'group' ? (
              <div
                key={row.id}
                className={cn(
                  'text-on-surface-variant text-label-small rounded-xl px-3 pt-3 pb-1 font-semibold transition-colors',
                  dropTarget === row.id &&
                    'bg-primary-container text-on-primary-container px-3 py-2 shadow-sm'
                )}
                onDragOver={(event) => {
                  if (editing && dragging) {
                    event.preventDefault();
                    setDropTarget(row.id);
                  }
                }}
                onDrop={(event) => editing && dropService(row.group, event)}
              >
                <span
                  className="flex min-w-0 items-center justify-between gap-2"
                  title={editing ? t('tab.dropIntoGroup') : undefined}
                >
                  <span className="min-w-0 flex-1 truncate">{row.label}</span>
                  <Badge
                    variant={dropTarget === row.id ? 'primary' : 'secondary'}
                    size="small"
                    className="shrink-0"
                  >
                    {row.count}
                  </Badge>
                </span>
              </div>
            ) : (
              <div
                key={row.id}
                className={cn(
                  'group relative flex min-w-0 items-center rounded-full transition-[background-color,color,box-shadow] duration-200',
                  dropTarget === row.id
                    ? 'bg-primary-container text-on-primary-container ring-primary ring-2'
                    : row.id === activeId
                      ? 'bg-secondary-container text-on-secondary-container font-medium'
                      : 'text-on-surface-variant',
                  dragging === row.service?.id && 'opacity-50'
                )}
                onDragOver={(event) => {
                  if (editing && row.service) {
                    event.preventDefault();
                    setDropTarget(row.id);
                  }
                }}
                onDrop={(event) => {
                  if (!editing || !row.service) return;
                  event.preventDefault();
                  const id = event.dataTransfer.getData('text/plain');
                  if (id && id !== row.service.id) {
                    const source = byService.get(id);
                    if (source && source.group?.trim().toLowerCase() === row.group.toLowerCase()) {
                      onMoveServiceBefore(id, row.service.id);
                    } else if (source) {
                      onOrganize(id, row.group);
                    }
                  }
                  setDragging(null);
                  setDropTarget(null);
                }}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={row.id === activeId}
                  title={row.label}
                  className={cn(
                    'state-layer focus-visible:focus-ring flex min-w-0 flex-1 items-center gap-3 rounded-full py-2 text-left text-sm font-medium transition-colors',
                    'pr-1 pl-2'
                  )}
                  onClick={() => !dragging && onActivate(row.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                      event.preventDefault();
                      const tabRows = rows.filter(
                        (candidate): candidate is Extract<Row, { kind: 'tab' }> =>
                          candidate.kind === 'tab'
                      );
                      const index = tabRows.findIndex((candidate) => candidate.id === row.id);
                      const nextIndex = event.key === 'ArrowDown' ? index + 1 : index - 1;
                      if (nextIndex >= 0 && nextIndex < tabRows.length) {
                        onActivate(tabRows[nextIndex].id);
                      }
                    } else if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      if (!dragging) onActivate(row.id);
                    }
                  }}
                >
                  <span className="relative shrink-0">
                    <span
                      aria-hidden="true"
                      className="grid size-10 place-items-center rounded-full shadow-sm transition-transform active:scale-95"
                      style={
                        row.color && !row.service?.logo
                          ? {
                              background: `color-mix(in oklab, ${row.color} 25%, var(--md-sys-color-surface-container-high, #e2e8f0))`,
                              color: `color-mix(in oklab, ${row.color} 85%, var(--md-sys-color-on-surface, #0f172a))`,
                            }
                          : {
                              background:
                                'var(--md-sys-color-surface-container-high, rgba(0,0,0,0.06))',
                            }
                      }
                    >
                      {row.service?.logo && !monochrome ? (
                        <Avatar src={row.service.logo} alt={row.label} size="md" rounded={true} />
                      ) : (
                        <Icon
                          className="grid size-6 place-items-center"
                          icon={row.icon}
                          size={20}
                        />
                      )}
                    </span>
                    {row.service && (
                      <span
                        className={cn(
                          'bg-surface shadow-elevation-1 ring-outline-variant/30 absolute -top-1 -right-1 z-10 flex size-5 items-center justify-center rounded-full ring-1',
                          row.service.monitoringPaused && 'ring-secondary'
                        )}
                        aria-hidden="true"
                      >
                        {row.service.monitoringPaused ? (
                          <StatusDot state="paused" />
                        ) : (
                          <StatusDot state={row.service.health} decorative />
                        )}
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{row.label}</span>
                  {row.service && (
                    <span className="sr-only">
                      {row.service.monitoringPaused
                        ? t('settings.monitoringPaused')
                        : t(`state.${row.service.health}`)}
                    </span>
                  )}
                </button>
                {editing && (
                  <div className="flex shrink-0 items-center gap-1 pr-2">
                    {row.service && (
                      <span
                        draggable
                        onDragStart={(event) => {
                          setDragging(row.service!.id);
                          event.dataTransfer.setData('text/plain', row.service!.id);
                          event.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDragging(null);
                          setDropTarget(null);
                        }}
                      >
                        <AppIconButton
                          size="extra-small"
                          icon="material-symbols:drag-indicator"
                          filledIcon="material-symbols:drag-indicator"
                          label={t('tab.dragService', { name: row.label })}
                          className="text-on-surface-variant hover:text-on-surface cursor-grab active:cursor-grabbing"
                        />
                      </span>
                    )}
                    <AppIconButton
                      size="extra-small"
                      icon="material-symbols:keyboard-arrow-up-outline-rounded"
                      filledIcon="material-symbols:keyboard-arrow-up-rounded"
                      label={t(row.service ? 'tab.moveServiceUp' : 'tab.moveUp', {
                        name: row.label,
                      })}
                      disabled={!canMove(row, -1)}
                      onClick={() => move(row, -1)}
                    />
                    <AppIconButton
                      size="extra-small"
                      icon="material-symbols:keyboard-arrow-down-outline-rounded"
                      filledIcon="material-symbols:keyboard-arrow-down-rounded"
                      label={t(row.service ? 'tab.moveServiceDown' : 'tab.moveDown', {
                        name: row.label,
                      })}
                      disabled={!canMove(row, 1)}
                      onClick={() => move(row, 1)}
                    />
                  </div>
                )}
                <AppIconButton
                  size="extra-small"
                  icon="material-symbols:close-outline-rounded"
                  filledIcon="material-symbols:close-rounded"
                  label={t('tab.removeFromSidebar', { name: row.label })}
                  showTooltip={false}
                  disabled={tabs.length === 1 && row.tab.serviceId === null}
                  className="hover:bg-error-container hover:text-on-error-container -translate-x-1 active:scale-95"
                  onClick={() => onRemoveTab(row.id)}
                />
              </div>
            )
          )}
        </nav>
        <AppButton
          className="mt-2 w-full"
          variant="tonal"
          icon="material-symbols:add-rounded"
          onClick={onNewTab}
        >
          {t('tab.new')}
        </AppButton>
        <AppButton
          className="mt-1 w-full justify-start"
          variant={settings ? 'tonal' : 'text'}
          aria-current={settings ? 'page' : undefined}
          icon="material-symbols:settings-rounded"
          onClick={onSettings}
        >
          {t('settings.title')}
        </AppButton>
      </aside>
    </>
  );
}
