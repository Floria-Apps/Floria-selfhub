import { Icon as Iconify, type IconProps as IconifyIconProps } from '@iconify/react/offline';

import { cn } from '@/lib/m3e/cn';

import { registerIcons, warnIfMissing } from './icon-registry';

/**
 * Icon component for Material Symbols Rounded.
 *
 * Usage:
 *   <Icon name="material-symbols:home-rounded" />
 *   <Icon name="material-symbols:home-outline-rounded" fill={true} />
 *
 * The name should be a full Iconify identifier (prefix:name).
 * Filled/outlined is controlled by the icon name itself, not a separate prop.
 * For "auto" fill (outline when unselected, filled when selected), use two Icons:
 *   <Icon name="material-symbols:home-outline-rounded" className="m3-icon-outline" />
 *   <Icon name="material-symbols:home-rounded" className="m3-icon-filled" />
 * with the m3-icon-auto wrapper (see AppIconButton for example).
 */
type IconProps = Omit<IconifyIconProps, 'children' | 'fill'> & {
  /** Full Iconify identifier, e.g. "material-symbols:home-rounded" */
  icon: string;
  /** Alias for `icon` — use either `icon` or `name` */
  name?: string;
  /** px, defaults to 24 */
  size?: number;
};

function Icon({ icon, name, size = 24, className, ...props }: IconProps) {
  const resolved = icon ?? name;
  if (!resolved) return null;
  const common = {
    'aria-hidden': true,
    'data-slot': 'icon',
    width: size,
    height: size,
    ...props,
  };
  warnIfMissing(resolved);
  return (
    <Iconify
      icon={resolved}
      {...common}
      className={cn('inline-block shrink-0 align-middle', className)}
    />
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export { Icon, registerIcons };
