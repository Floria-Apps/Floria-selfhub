import React, { type ReactNode, isValidElement, cloneElement } from 'react';
import { cn } from '@/lib/m3e/cn';
import { Icon } from '@/components/ui/icon';

const DropdownMenuCloseContext = React.createContext<(() => void) | null>(null);

interface DropdownMenuItemProps {
  children: ReactNode;
  onClick?: () => void;
  icon?: string;
  className?: string;
  href?: string;
  danger?: boolean;
  disabled?: boolean;
}

function DropdownMenuItem({
  children,
  onClick,
  icon,
  className,
  href,
  danger,
  disabled = false,
}: DropdownMenuItemProps) {
  const closeMenu = React.useContext(DropdownMenuCloseContext);
  const handleClick = () => {
    onClick?.();
    closeMenu?.();
  };
  const base =
    'state-layer focus-visible:focus-ring relative flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors disabled:pointer-events-none disabled:opacity-50';
  const tone = danger
    ? 'text-error hover:bg-error-container hover:text-on-error-container'
    : 'text-on-surface hover:bg-surface-container-high';
  if (href) {
    return (
      <a
        href={disabled ? undefined : href}
        aria-disabled={disabled || undefined}
        className={cn(base, tone, className, disabled && 'pointer-events-none opacity-50')}
        onClick={disabled ? undefined : handleClick}
      >
        {icon && <Icon icon={icon} size={18} />}
        {children}
      </a>
    );
  }
  return (
    <button
      type="button"
      disabled={disabled}
      className={cn(base, tone, className)}
      onClick={handleClick}
    >
      {icon && <Icon icon={icon} size={18} />}
      {children}
    </button>
  );
}

interface DropdownMenuSeparatorProps {
  className?: string;
}

function DropdownMenuSeparator({ className }: DropdownMenuSeparatorProps) {
  return <div role="separator" className={cn('bg-outline-variant my-1 h-px', className)} />;
}

interface DropdownMenuCheckboxItemProps {
  children: ReactNode;
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  icon?: string;
}

function DropdownMenuCheckboxItem({
  children,
  checked,
  onCheckedChange,
  icon,
}: DropdownMenuCheckboxItemProps) {
  const closeMenu = React.useContext(DropdownMenuCloseContext);
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={checked}
      onClick={() => {
        onCheckedChange?.(!checked);
        closeMenu?.();
      }}
      className="text-on-surface state-layer focus-visible:focus-ring relative flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors disabled:pointer-events-none disabled:opacity-50"
    >
      <span className="grid size-4 shrink-0 place-items-center">
        {checked && <Icon icon="material-symbols:check-rounded" size={16} />}
      </span>
      {icon && <Icon icon={icon} size={18} />}
      {children}
    </button>
  );
}

interface DropdownMenuProps {
  id: string;
  trigger?: ReactNode;
  children?: ReactNode;
  className?: string;
  menuLabel?: string;
}

export function DropdownMenu({ id, trigger, children, className, menuLabel }: DropdownMenuProps) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const toggle = () => setOpen((v) => !v);
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') setOpen(false);
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
    }
  };

  // If trigger is a valid element (e.g., AppButton), clone it and inject props
  // Otherwise, wrap in a default button
  let triggerElement: ReactNode;
  if (trigger && isValidElement(trigger)) {
    const safeTrigger = trigger as React.ReactElement<
      {
        onClick?: (e: React.MouseEvent) => void;
        onKeyDown?: (e: React.KeyboardEvent) => void;
      } & Record<string, unknown>
    >;
    triggerElement = cloneElement(safeTrigger, {
      'aria-haspopup': 'menu',
      'aria-expanded': open,
      'aria-controls': id,
      onClick: (e: React.MouseEvent) => {
        e.stopPropagation();
        toggle();
        safeTrigger.props.onClick?.(e);
      },
      onKeyDown: (e: React.KeyboardEvent) => {
        handleKeyDown(e);
        safeTrigger.props.onKeyDown?.(e);
      },
    });
  } else {
    triggerElement = (
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
        onKeyDown={handleKeyDown}
        className="text-label-large text-primary state-layer focus-visible:focus-ring inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 transition-colors"
      >
        {trigger && isValidElement(trigger) ? (
          // Guard against nested buttons: wrap element triggers in a span
          <span className="inline-flex items-center gap-2">{trigger}</span>
        ) : (
          <Icon icon="material-symbols:more-vert" size={20} />
        )}
        <Icon
          icon="material-symbols:expand-more-rounded"
          size={18}
          className={cn('transition-transform duration-200', open && 'rotate-180')}
        />
      </button>
    );
  }

  return (
    <DropdownMenuCloseContext.Provider value={() => setOpen(false)}>
      <div ref={ref} className={cn('relative inline-flex', className)}>
        {triggerElement}
        {open && (
          <div
            id={id}
            role="menu"
            aria-label={menuLabel ?? (typeof trigger === 'string' ? trigger : undefined)}
            className="bg-surface-container-high shadow-elevation-2 absolute top-full right-0 z-30 mt-2 max-h-[min(70vh,32rem)] min-w-48 overflow-y-auto rounded-2xl p-2"
          >
            {children}
          </div>
        )}
      </div>
    </DropdownMenuCloseContext.Provider>
  );
}

DropdownMenu.Item = DropdownMenuItem;
DropdownMenu.Separator = DropdownMenuSeparator;
DropdownMenu.CheckboxItem = DropdownMenuCheckboxItem;
