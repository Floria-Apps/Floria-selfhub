import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/m3e/cn';

interface SelectOption<T> {
  value: T;
  label: string;
  icon?: string;
  iconColor?: string;
  disabled?: boolean;
}

export interface SelectOptionGroup<T> {
  label: string;
  options: SelectOption<T>[];
}

type SelectOptions<T> = (SelectOption<T> | SelectOptionGroup<T>)[];

interface SelectProps<T> {
  id: string;
  label: string;
  options: SelectOptions<T>;
  value: T;
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: boolean;
  helperText?: string;
  required?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  noResultsText?: string;
  noOptionsText?: string;
  maxHeight?: number;
}

export function Select<T>({
  id,
  label,
  options,
  value,
  onChange,
  placeholder,
  disabled = false,
  error = false,
  helperText,
  required = false,
  searchable = false,
  searchPlaceholder = 'Search...',
  noResultsText = 'No results',
  noOptionsText = 'No options',
  maxHeight = 256,
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [searchQuery, setSearchQuery] = useState('');
  const [dropdownPosition, setDropdownPosition] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef<HTMLButtonElement[]>([]);

  // Flatten options with group info
  const flatOptions = useMemo(() => {
    const flat: Array<SelectOption<T> & { group?: string }> = [];
    options.forEach((opt) => {
      if ('options' in opt) {
        opt.options.forEach((o) => flat.push({ ...o, group: opt.label }));
      } else {
        flat.push({ ...opt });
      }
    });
    return flat;
  }, [options]);

  const updateDropdownPosition = useCallback(() => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setDropdownPosition({
        top: rect.bottom + window.scrollY + 6, // mt-1.5 = 6px
        left: rect.left + window.scrollX,
        width: rect.width,
      });
    }
  }, []);

  const openMenu = useCallback(() => {
    if (disabled) return;
    setOpen(true);
    // Update position immediately and on next frame for accuracy
    updateDropdownPosition();
    requestAnimationFrame(updateDropdownPosition);
    const selectedIndex = flatOptions.findIndex((opt) => opt.value === value);
    setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
  }, [disabled, value, flatOptions, updateDropdownPosition]);

  const close = useCallback(() => {
    setOpen(false);
    setDropdownPosition(null);
  }, []);

  // Filter options based on search query
  const filteredOptions = useMemo(() => {
    if (!searchable || !searchQuery.trim()) return flatOptions;
    const query = searchQuery.toLowerCase();
    return flatOptions.filter(
      (opt) => opt.label.toLowerCase().includes(query) || opt.group?.toLowerCase().includes(query)
    );
  }, [flatOptions, searchable, searchQuery]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!open) return;
      switch (event.key) {
        case 'Escape':
          event.preventDefault();
          close();
          break;
        case 'ArrowDown':
          event.preventDefault();
          setHighlightedIndex((prev) => Math.min(prev + 1, filteredOptions.length - 1));
          break;
        case 'ArrowUp':
          event.preventDefault();
          setHighlightedIndex((prev) => Math.max(prev - 1, 0));
          break;
        case 'Enter':
        case ' ':
          event.preventDefault();
          if (highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
            onChange(filteredOptions[highlightedIndex].value);
            close();
          }
          break;
        case 'Tab':
          close();
          break;
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, filteredOptions, highlightedIndex, onChange, close]);

  // Click outside to close
  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || dropdownRef.current?.contains(target)) return;
      close();
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open, close]);

  // Update position on scroll/resize
  useEffect(() => {
    if (!open) return;
    const handleScroll = () => updateDropdownPosition();
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleScroll);
    return () => {
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleScroll);
    };
  }, [open, updateDropdownPosition]);

  // Scroll highlighted option into view
  useEffect(() => {
    if (open && highlightedIndex >= 0) {
      optionsRef.current[highlightedIndex]?.scrollIntoView({ block: 'nearest' });
    }
  }, [open, highlightedIndex]);

  const selectedOption = flatOptions.find((opt) => opt.value === value);
  const displayLabel = selectedOption?.label ?? placeholder ?? '';

  const dropdownContent = (
    <div
      ref={dropdownRef}
      role="listbox"
      className="bg-surface-container-high shadow-elevation-2 border-outline-variant fixed z-50 overflow-hidden rounded-2xl border"
      style={{
        top: dropdownPosition?.top ?? 0,
        left: dropdownPosition?.left ?? 0,
        width: dropdownPosition?.width ?? 'auto',
        maxHeight: `${maxHeight}px`,
      }}
    >
      {searchable && (
        <div className="border-outline-variant border-b p-1">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="bg-surface-container focus-visible:focus-ring w-full rounded-xl px-3 py-2 text-sm"
            autoFocus
            autoComplete="off"
          />
        </div>
      )}
      <ul
        className="overflow-y-auto p-1"
        style={{ maxHeight: `${maxHeight - (searchable ? 50 : 0)}px` }}
      >
        {filteredOptions.length === 0 && (
          <li className="text-on-surface-variant px-3 py-3 text-center text-sm">
            {searchable ? noResultsText : noOptionsText}
          </li>
        )}
        {filteredOptions.map((option, index) => (
          <li key={String(option.value)} role="presentation">
            {option.group &&
              index === filteredOptions.findIndex((o) => o.group === option.group) && (
                <li className="text-on-surface-variant px-3 py-1.5 text-xs font-medium tracking-wide uppercase">
                  {option.group}
                </li>
              )}
            <button
              ref={(el) => {
                optionsRef.current[index] = el as HTMLButtonElement;
              }}
              type="button"
              role="option"
              aria-selected={option.value === value}
              aria-disabled={option.disabled || disabled}
              onClick={() => {
                if (!option.disabled && !disabled) {
                  onChange(option.value);
                  close();
                }
              }}
              onMouseEnter={() => setHighlightedIndex(index)}
              className={cn(
                'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
                option.value === value
                  ? 'bg-secondary-container text-on-secondary-container'
                  : index === highlightedIndex
                    ? 'bg-surface-container text-on-surface'
                    : 'text-on-surface hover:bg-surface-container',
                option.disabled && 'cursor-not-allowed opacity-50'
              )}
            >
              {option.icon && (
                <Icon icon={option.icon} size={20} color={option.iconColor} className="shrink-0" />
              )}
              <span className="flex-1 truncate">{option.label}</span>
              {option.value === value && (
                <Icon
                  icon="material-symbols:check-rounded"
                  size={18}
                  className="text-primary shrink-0"
                />
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="relative w-full">
      <label htmlFor={id} className="text-on-surface block text-sm font-medium">
        {label}{' '}
        {required && (
          <span className="text-error" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={openMenu}
        disabled={disabled}
        className={cn(
          'text-body-large flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl px-4 py-2.5 transition-colors',
          'focus-visible:focus-ring border-2',
          disabled
            ? 'bg-surface-container-lowest text-on-surface-variant border-outline cursor-not-allowed'
            : error
              ? 'border-error bg-error-container/10 hover:bg-error-container/20 text-on-surface'
              : 'border-outline-variant bg-surface-container-highest hover:bg-surface-container-high text-on-surface'
        )}
      >
        <span
          className={cn(
            'flex flex-1 items-center gap-2 truncate',
            !selectedOption && 'text-on-surface-variant'
          )}
        >
          {selectedOption?.icon && (
            <Icon
              icon={selectedOption.icon}
              size={20}
              color={selectedOption.iconColor}
              className="shrink-0"
            />
          )}
          {displayLabel}
        </span>
        <Icon
          icon="material-symbols:keyboard-arrow-down-rounded"
          size={24}
          className={cn(
            'text-on-surface-variant shrink-0 transition-transform duration-200',
            open && 'rotate-180'
          )}
        />
      </button>

      {open && dropdownPosition && createPortal(dropdownContent, document.body)}

      {error && helperText && (
        <p className="text-error mt-1.5 text-sm" role="alert">
          {helperText}
        </p>
      )}
      {!error && helperText && (
        <p className="text-on-surface-variant mt-1.5 text-sm">{helperText}</p>
      )}
    </div>
  );
}
