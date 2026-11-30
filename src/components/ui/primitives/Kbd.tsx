import { cn } from '@/lib/m3e/cn';

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'border-outline-variant bg-surface-container-high text-label-small text-on-surface-variant inline-flex min-h-5 min-w-5 items-center justify-center rounded-md border px-1',
        className
      )}
    >
      {children}
    </kbd>
  );
}

export function KbdGroup({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <span className={cn('inline-flex items-center gap-1', className)}>{children}</span>;
}
