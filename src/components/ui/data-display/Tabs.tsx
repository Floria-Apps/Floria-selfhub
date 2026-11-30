import React, { type ReactNode } from 'react';
import { cn } from '@/lib/m3e/cn';

interface TabItem {
  value: string;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
}

interface TabsProps {
  value: string;
  onChange: (value: string) => void;
  tabs: TabItem[];
  variant?: 'primary' | 'secondary' | 'outline';
  fullWidth?: boolean;
  className?: string;
}

export function Tabs({
  value,
  onChange,
  tabs,
  variant = 'primary',
  fullWidth = false,
  className,
}: TabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Abas"
      className={cn('flex gap-1', fullWidth && 'w-full', className)}
    >
      {tabs.map((tab) => (
        <TabButton
          key={tab.value}
          tab={tab}
          isActive={value === tab.value}
          variant={variant}
          fullWidth={fullWidth}
          onClick={() => !tab.disabled && onChange(tab.value)}
        />
      ))}
    </div>
  );
}

interface TabButtonProps {
  tab: TabItem;
  isActive: boolean;
  variant: 'primary' | 'secondary' | 'outline';
  fullWidth: boolean;
  onClick: () => void;
}

function TabButton({ tab, isActive, variant, fullWidth, onClick }: TabButtonProps) {
  const baseClasses =
    'focus-visible:focus-ring inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-label-large font-medium transition-colors';

  const variantClasses = {
    primary: isActive
      ? 'bg-primary text-on-primary shadow-elevation-1'
      : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface',
    secondary: isActive
      ? 'bg-secondary-container text-on-secondary-container'
      : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface',
    outline: isActive
      ? 'bg-primary-container text-on-primary-container border border-primary'
      : 'text-on-surface-variant border border-outline-variant hover:bg-surface-container-high hover:text-on-surface',
  };

  return (
    <button
      role="tab"
      aria-selected={isActive}
      aria-disabled={tab.disabled}
      disabled={tab.disabled}
      onClick={onClick}
      className={cn(
        baseClasses,
        variantClasses[variant],
        tab.disabled && 'cursor-not-allowed opacity-50',
        fullWidth && 'flex-1'
      )}
    >
      {tab.icon && <span className="flex-shrink-0">{tab.icon}</span>}
      {tab.label}
    </button>
  );
}

interface TabPanelsProps {
  value: string;
  children: ReactNode;
}

export function TabPanels({ value, children }: TabPanelsProps) {
  return (
    <div role="tabpanel" id={`panel-${value}`}>
      {children}
    </div>
  );
}

interface TabPanelProps {
  value: string;
  children: ReactNode;
  className?: string;
}

export function TabPanel({ value, children, className }: TabPanelProps) {
  const context = React.useContext(TabsContext);
  if (!context) throw new Error('TabPanel must be used within Tabs');

  const isActive = context.value === value;

  return (
    <div
      role="tabpanel"
      id={`panel-${value}`}
      aria-labelledby={`tab-${value}`}
      hidden={!isActive}
      className={cn('animate-in fade-in duration-200', className)}
    >
      {isActive && children}
    </div>
  );
}

interface TabsContextValue {
  value: string;
  onChange: (value: string) => void;
}

const TabsContext = React.createContext<TabsContextValue | null>(null);

interface TabsRootProps {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  className?: string;
}

export function TabsRoot({ value, onChange, children, className }: TabsRootProps) {
  return (
    <TabsContext.Provider value={{ value, onChange }}>
      <div className={cn('flex flex-col', className)}>{children}</div>
    </TabsContext.Provider>
  );
}

export function TabsList({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div role="tablist" className={cn('flex gap-1', className)}>
      {children}
    </div>
  );
}

export function TabsTrigger({
  value,
  children,
  disabled,
  className,
}: {
  value: string;
  children: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  const context = React.useContext(TabsContext);
  if (!context) throw new Error('TabsTrigger must be used within TabsRoot');

  const isActive = context.value === value;

  return (
    <button
      role="tab"
      id={`tab-${value}`}
      aria-selected={isActive}
      aria-controls={`panel-${value}`}
      aria-disabled={disabled}
      disabled={disabled}
      onClick={() => !disabled && context.onChange(value)}
      className={cn(
        'text-label-large focus-visible:focus-ring inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 font-medium transition-colors',
        isActive
          ? 'bg-primary text-on-primary shadow-elevation-1'
          : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface',
        disabled && 'cursor-not-allowed opacity-50',
        className
      )}
    >
      {children}
    </button>
  );
}

export function TabsContent({
  value,
  children,
  className,
}: {
  value: string;
  children: ReactNode;
  className?: string;
}) {
  const context = React.useContext(TabsContext);
  if (!context) throw new Error('TabsContent must be used within TabsRoot');

  const isActive = context.value === value;

  return (
    <div
      role="tabpanel"
      id={`panel-${value}`}
      aria-labelledby={`tab-${value}`}
      hidden={!isActive}
      className={cn('animate-in fade-in duration-200', className)}
    >
      {isActive && children}
    </div>
  );
}
