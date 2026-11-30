import React from 'react';
import { Group, Panel, Separator } from 'react-resizable-panels';
import { cn } from '@/lib/m3e/cn';
import { Icon } from '@/components/ui/icon';

const ResizablePanelGroup = Group;

const ResizablePanel = Panel;

const ResizableHandle = ({
  withHandle,
  className,
  ...props
}: React.ComponentProps<typeof Separator> & {
  withHandle?: boolean;
}) => (
  <Separator
    className={cn(
      'bg-outline-variant hover:bg-primary focus-visible:focus-ring relative flex h-full w-px items-center justify-center transition-colors aria-[orientation=vertical]:h-px aria-[orientation=vertical]:w-full',
      className
    )}
    {...props}
  >
    {withHandle && (
      <div
        className={cn(
          'border-outline-variant bg-surface-container-high shadow-elevation-1 z-10 flex h-4 w-3 items-center justify-center rounded-xs border transition-all duration-150',
          'hover:bg-surface-container-highest hover:border-outline hover:scale-110',
          'active:scale-95',
          'focus-visible:focus-ring'
        )}
        aria-hidden="true"
      >
        <Icon
          icon="material-symbols:drag-indicator"
          size={14}
          className="text-on-surface-variant transition-opacity duration-150"
        />
      </div>
    )}
  </Separator>
);

export { ResizablePanelGroup, ResizablePanel, ResizableHandle };
