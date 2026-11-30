import { BASELINE } from './baseline';

export const SCHEME_VARIANTS = [
  'baseline',
  'tonalSpot',
  'expressive',
  'vibrant',
  'neutral',
  'fidelity',
  'content',
  'rainbow',
  'fruitSalad',
  'monochrome',
  'image',
] as const;
export type SchemeVariant = (typeof SCHEME_VARIANTS)[number];

export const CONTRAST_LEVELS = { standard: 0, medium: 0.5, high: 1 } as const;
export type ContrastLevel = keyof typeof CONTRAST_LEVELS;

/** membership check that narrows an unknown value to one of the unions */
export const isOneOf = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === 'string' && list.some((x) => x === v);

export const isContrastLevel = (v: unknown): v is ContrastLevel =>
  typeof v === 'string' && v in CONTRAST_LEVELS;

export const SPEC_VERSIONS = ['2021', '2025'] as const;
export type SpecVersion = (typeof SPEC_VERSIONS)[number];

/** The baseline seed (M3's #6750A4). */
export const BASELINE_SEED = '#6750A4';

/** Key colors of a scheme. Only `primary` is required; the others are
 *  image swatches that the `image` variant turns into palettes directly. */
export type SchemeSource = {
  primary: string;
  secondary?: string;
  tertiary?: string;
  neutral?: string;
};

export type SchemeOptions = {
  source: SchemeSource;
  variant?: SchemeVariant;
  contrast?: ContrastLevel;
  spec?: SpecVersion;
  dark?: boolean;
};

type Oklch = { l: number; c: number; h: number };
type Palette = { hue: number; chroma: number; tone: (tone: number) => string };
type DynamicScheme = {
  primaryPalette: Palette;
  secondaryPalette: Palette;
  tertiaryPalette: Palette;
  neutralPalette: Palette;
  neutralVariantPalette: Palette;
  errorPalette: Palette;
  isDark: boolean;
  contrastLevel: number;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const rad = (degrees: number) => (degrees * Math.PI) / 180;
const deg = (radians: number) => (radians * 180) / Math.PI;
const linear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
const gamma = (value: number) =>
  value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;

function parseHex(hex: string): [number, number, number] {
  if (!/^#[\da-f]{6}$/i.test(hex)) throw new Error(`Invalid M3 seed color: ${hex}`);
  return [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
}

function toOklch(hex: string): Oklch {
  const [red, green, blue] = parseHex(hex).map(linear);
  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const b = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: lightness, c: Math.hypot(a, b), h: (deg(Math.atan2(b, a)) + 360) % 360 };
}

function oklchToHex({ l, c, h }: Oklch): string {
  const angle = rad(h);

  const convert = (chroma: number) => {
    const aa = chroma * Math.cos(angle);
    const bb = chroma * Math.sin(angle);
    const ll = l + 0.3963377774 * aa + 0.2158037573 * bb;
    const mm = l - 0.1055613458 * aa - 0.0638541728 * bb;
    const ss = l - 0.0894841775 * aa - 1.291485548 * bb;
    const L = ll ** 3;
    const M = mm ** 3;
    const S = ss ** 3;
    return [
      gamma(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S),
      gamma(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S),
      gamma(-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S),
    ];
  };

  let chroma = c;
  let rgb = convert(chroma);
  for (
    let attempt = 0;
    attempt < 18 && rgb.some((channel) => channel < 0 || channel > 1);
    attempt++
  ) {
    chroma *= 0.85;
    rgb = convert(chroma);
  }
  return `#${rgb
    .map((channel) =>
      Math.round(clamp(channel, 0, 1) * 255)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;
}

function toneToOklabLightness(tone: number) {
  const lstar = clamp(tone, 0, 100);
  const luminance = lstar > 8 ? ((lstar + 16) / 116) ** 3 : lstar / 903.2962962962963;
  return Math.cbrt(luminance);
}

function makePalette(hue: number, chroma: number): Palette {
  const normalizedHue = (hue + 360) % 360;
  const boundedChroma = clamp(chroma, 0, 0.4);
  return {
    hue: normalizedHue,
    chroma: boundedChroma,
    tone: (tone) =>
      oklchToHex({ l: toneToOklabLightness(tone), c: boundedChroma, h: normalizedHue }),
  };
}

function paletteFromSeed(hex: string | undefined, minChroma: number) {
  if (!hex) return undefined;
  const seed = toOklch(hex);
  return makePalette(seed.h, Math.max(seed.c, minChroma));
}

function rotate(palette: Palette, hue: number, chroma = palette.chroma) {
  return makePalette(palette.hue + hue, chroma);
}

/** Build a compact native OKLCH palette set without a runtime color package. */
export function createDynamicScheme({
  source,
  variant = 'tonalSpot',
  contrast = 'standard',
  dark = false,
}: SchemeOptions): DynamicScheme {
  const seed = toOklch(source.primary);
  const colorful = Math.max(seed.c, 0.12);
  let primary: Palette;
  let secondary: Palette;
  let tertiary: Palette;
  let neutral: Palette;
  let neutralVariant: Palette;

  if (variant === 'image') {
    primary = paletteFromSeed(source.primary, 0.12)!;
    secondary = paletteFromSeed(source.secondary, 0.045) ?? rotate(primary, 0, 0.06);
    tertiary = paletteFromSeed(source.tertiary, 0.08) ?? rotate(primary, 60, 0.1);
    const neutralSeed = source.neutral ? toOklch(source.neutral) : seed;
    neutral = makePalette(neutralSeed.h, 0.025);
    neutralVariant = makePalette(neutralSeed.h, 0.045);
  } else {
    switch (variant) {
      case 'baseline':
      case 'tonalSpot':
        primary = makePalette(seed.h, 0.14);
        secondary = makePalette(seed.h, 0.06);
        tertiary = rotate(makePalette(seed.h, 0.12), 60);
        neutral = makePalette(seed.h, 0.015);
        neutralVariant = makePalette(seed.h, 0.035);
        break;
      case 'expressive':
        primary = rotate(makePalette(seed.h, Math.max(colorful, 0.16)), 240);
        secondary = rotate(primary, 30, 0.08);
        tertiary = rotate(primary, 60, 0.14);
        neutral = rotate(primary, 15, 0.025);
        neutralVariant = rotate(primary, 15, 0.045);
        break;
      case 'vibrant':
        primary = makePalette(seed.h, Math.max(colorful, 0.2));
        secondary = rotate(primary, 15, 0.11);
        tertiary = rotate(primary, 45, 0.16);
        neutral = makePalette(seed.h, 0.025);
        neutralVariant = makePalette(seed.h, 0.05);
        break;
      case 'neutral':
        primary = makePalette(seed.h, 0.07);
        secondary = makePalette(seed.h, 0.035);
        tertiary = rotate(primary, 30, 0.05);
        neutral = makePalette(seed.h, 0.008);
        neutralVariant = makePalette(seed.h, 0.02);
        break;
      case 'monochrome':
        primary = makePalette(seed.h, 0);
        secondary = makePalette(seed.h, 0);
        tertiary = makePalette(seed.h, 0);
        neutral = makePalette(seed.h, 0);
        neutralVariant = makePalette(seed.h, 0);
        break;
      case 'rainbow':
        primary = makePalette(seed.h, 0.16);
        secondary = rotate(primary, 60, 0.16);
        tertiary = rotate(primary, 120, 0.16);
        neutral = makePalette(seed.h, 0.015);
        neutralVariant = makePalette(seed.h, 0.035);
        break;
      case 'fruitSalad':
        primary = rotate(makePalette(seed.h, Math.max(colorful, 0.16)), -50);
        secondary = rotate(primary, 50, 0.08);
        tertiary = rotate(primary, 100, 0.14);
        neutral = makePalette(seed.h, 0.02);
        neutralVariant = makePalette(seed.h, 0.04);
        break;
      case 'fidelity':
      case 'content':
      default:
        primary = makePalette(seed.h, Math.max(seed.c, 0.08));
        secondary = makePalette(seed.h, Math.max(seed.c * 0.25, 0.04));
        tertiary = rotate(primary, 60, Math.max(seed.c * 0.4, 0.08));
        neutral = makePalette(seed.h, 0.015);
        neutralVariant = makePalette(seed.h, 0.035);
    }
  }

  return {
    primaryPalette: primary,
    secondaryPalette: secondary,
    tertiaryPalette: tertiary,
    neutralPalette: neutral,
    neutralVariantPalette: neutralVariant,
    errorPalette: makePalette(25, 0.2),
    isDark: dark,
    contrastLevel: CONTRAST_LEVELS[contrast],
  };
}

/** every role, keyed by its CSS name (`on-primary-container`) */
export const COLOR_ROLES = Object.keys(BASELINE.light);
export type ColorScheme = Record<string, string>;

function paletteTones(palette: Palette) {
  return PALETTE_TONES.map((tone) => palette.tone(tone));
}

export function generateScheme(opts: SchemeOptions): ColorScheme {
  const { variant = 'tonalSpot', contrast = 'standard', dark = false } = opts;
  if (variant === 'baseline' && contrast === 'standard') {
    return { ...BASELINE[dark ? 'dark' : 'light'] };
  }

  const scheme = createDynamicScheme(opts);
  const level = scheme.contrastLevel;
  const tones = (light: number, darkTone: number) => (dark ? darkTone : light);
  const paletteColor = (palette: Palette, lightTone: number, darkTone: number) =>
    palette.tone(tones(lightTone, darkTone));
  const pair = (name: string, palette: Palette) => {
    const primaryTone = dark ? 80 + level * 8 : 40 - level * 10;
    const onTone = dark ? 20 - level * 10 : 100;
    const containerTone = dark ? 30 - level * 10 : 90 + level * 5;
    const onContainerTone = dark ? 90 + level * 5 : 10 - level * 4;
    return {
      [name]: palette.tone(primaryTone),
      [`on-${name}`]: palette.tone(onTone),
      [`${name}-container`]: palette.tone(containerTone),
      [`on-${name}-container`]: palette.tone(onContainerTone),
      [`${name}-dim`]: palette.tone(dark ? 80 : 40),
      [`${name}-fixed`]: palette.tone(90),
      [`${name}-fixed-dim`]: palette.tone(80),
      [`on-${name}-fixed`]: palette.tone(10),
      [`on-${name}-fixed-variant`]: palette.tone(30),
    };
  };

  const surfaceTone = (tone: number) => scheme.neutralPalette.tone(tone);
  const surface = dark ? 12 : 97;
  const output: ColorScheme = {
    ...pair('primary', scheme.primaryPalette),
    ...pair('secondary', scheme.secondaryPalette),
    ...pair('tertiary', scheme.tertiaryPalette),
    background: surfaceTone(surface),
    'on-background': surfaceTone(dark ? 90 : 10),
    error: paletteColor(scheme.errorPalette, 40 - level * 10, 80 + level * 8),
    'error-dim': paletteColor(scheme.errorPalette, 40, 80),
    'on-error': paletteColor(scheme.errorPalette, 100, 20 - level * 10),
    'error-container': paletteColor(scheme.errorPalette, 90 + level * 5, 30 - level * 10),
    'on-error-container': paletteColor(scheme.errorPalette, 10 - level * 4, 90 + level * 5),
    'inverse-on-surface': surfaceTone(dark ? 20 : 95),
    'inverse-primary': scheme.primaryPalette.tone(dark ? 40 : 80),
    'inverse-surface': surfaceTone(dark ? 90 : 20),
    'on-surface': surfaceTone(dark ? 90 : 10),
    'on-surface-variant': scheme.neutralVariantPalette.tone(dark ? 80 : 30),
    outline: scheme.neutralVariantPalette.tone(dark ? 60 : 50),
    'outline-variant': scheme.neutralVariantPalette.tone(dark ? 30 : 80),
    scrim: '#000000',
    shadow: '#000000',
    surface: surfaceTone(surface),
    'surface-bright': surfaceTone(dark ? 32 : 98),
    'surface-container': surfaceTone(dark ? 18 : 93),
    'surface-container-high': surfaceTone(dark ? 23 : 90),
    'surface-container-highest': surfaceTone(dark ? 28 : 87),
    'surface-container-low': surfaceTone(dark ? 14 : 95),
    'surface-container-lowest': surfaceTone(dark ? 8 : 98),
    'surface-dim': surfaceTone(dark ? 10 : 87),
    'surface-tint': paletteColor(scheme.primaryPalette, 40 - level * 10, 80 + level * 8),
    'surface-variant': scheme.neutralVariantPalette.tone(dark ? 30 : 90),
  };

  return output;
}

/** the tones M3 tools show for a tonal palette */
export const PALETTE_TONES = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 98, 99, 100] as const;

export function schemePalettes(opts: SchemeOptions) {
  const scheme = createDynamicScheme(opts);
  return {
    primary: paletteTones(scheme.primaryPalette),
    secondary: paletteTones(scheme.secondaryPalette),
    tertiary: paletteTones(scheme.tertiaryPalette),
    neutral: paletteTones(scheme.neutralPalette),
    'neutral-variant': paletteTones(scheme.neutralVariantPalette),
    error: paletteTones(scheme.errorPalette),
  };
}

/* ---------- CSS ---------- */

export function schemeToCss(scheme: ColorScheme, indent = '  '): string {
  return Object.entries(scheme)
    .map(([role, hex]) => `${indent}--md-sys-color-${role}: ${hex};`)
    .join('\n');
}

/** `:root { ...light } .dark { ...dark }` for one theme */
export function themeCss(
  opts: Omit<SchemeOptions, 'dark'>,
  selectors = { light: ':root', dark: '.dark' }
): string {
  const light = generateScheme({ ...opts, dark: false });
  const dark = generateScheme({ ...opts, dark: true });
  return `${selectors.light} {\n${schemeToCss(light)}\n}\n\n${selectors.dark} {\n${schemeToCss(dark)}\n}\n`;
}
