import { describe, expect, it } from 'vitest';
import { BASELINE } from '../m3e/baseline';
import {
  generateScheme,
  SCHEME_VARIANTS,
  schemePalettes,
  themeCss,
  type SchemeVariant,
} from '../m3e/color';

function luminance(hex: string) {
  const channels = hex.match(/[\da-f]{2}/gi)?.map((channel) => Number.parseInt(channel, 16) / 255);
  if (!channels || channels.length !== 3) throw new Error(`Invalid color: ${hex}`);
  const linear = channels.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrastRatio(first: string, second: string) {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0]! + 0.05) / (values[1]! + 0.05);
}

describe('native M3 color schemes', () => {
  it('keeps the baseline color roles and preset values', () => {
    for (const dark of [false, true]) {
      const scheme = generateScheme({ source: { primary: '#6750A4' }, variant: 'baseline', dark });
      expect(Object.keys(scheme).sort()).toEqual(Object.keys(BASELINE.light).sort());
      expect(scheme).toEqual(BASELINE[dark ? 'dark' : 'light']);
    }
  });

  it('generates complete light and dark schemes for all variants', () => {
    for (const variant of SCHEME_VARIANTS) {
      for (const dark of [false, true]) {
        const scheme = generateScheme({
          source: { primary: '#3b82f6', secondary: '#15a38a', tertiary: '#e87845' },
          variant,
          dark,
        });
        expect(Object.keys(scheme).sort()).toEqual(Object.keys(BASELINE.light).sort());
        expect(Object.values(scheme).every((color) => /^#[\da-f]{6}$/i.test(color))).toBe(true);
      }
    }
  });

  it('uses lighter, ordered dark surfaces for the app canvas and cards', () => {
    const scheme = generateScheme({
      source: { primary: '#6750a4' },
      variant: 'tonalSpot',
      dark: true,
    });

    expect(luminance(scheme.surface!)).toBeGreaterThan(luminance('#141218'));
    expect(luminance(scheme['surface-container-lowest']!)).toBeLessThan(
      luminance(scheme['surface-container-low']!)
    );
    expect(luminance(scheme['surface-container-low']!)).toBeLessThan(
      luminance(scheme['surface-container']!)
    );
    expect(luminance(scheme['surface-container']!)).toBeLessThan(
      luminance(scheme['surface-container-high']!)
    );
    expect(luminance(scheme['surface-container-high']!)).toBeLessThan(
      luminance(scheme['surface-container-highest']!)
    );
  });

  it('uses softer, ordered light surfaces for the app canvas and cards', () => {
    const scheme = generateScheme({
      source: { primary: '#6750a4' },
      variant: 'tonalSpot',
    });

    expect(luminance(scheme.surface!)).toBeLessThan(luminance('#ffffff'));
    expect(luminance(scheme['surface-container-lowest']!)).toBeLessThan(1);
    expect(luminance(scheme['surface-container-lowest']!)).toBeGreaterThan(
      luminance(scheme['surface-container-low']!)
    );
    expect(luminance(scheme['surface-container-low']!)).toBeGreaterThan(
      luminance(scheme['surface-container']!)
    );
    expect(luminance(scheme['surface-container']!)).toBeGreaterThan(
      luminance(scheme['surface-container-high']!)
    );
    expect(luminance(scheme['surface-container-high']!)).toBeGreaterThan(
      luminance(scheme['surface-container-highest']!)
    );
  });

  it('maintains accessible focus and text contrast on light and dark surfaces', () => {
    for (const contrast of ['standard', 'medium', 'high'] as const) {
      for (const dark of [false, true]) {
        const scheme = generateScheme({
          source: { primary: '#6750a4' },
          variant: 'tonalSpot',
          contrast,
          dark,
        });
        for (const surface of ['surface', 'surface-container-highest']) {
          expect(contrastRatio(scheme.secondary!, scheme[surface]!)).toBeGreaterThanOrEqual(3);
          expect(contrastRatio(scheme['on-surface']!, scheme[surface]!)).toBeGreaterThanOrEqual(
            4.5
          );
        }
      }
    }
  });

  it('returns stable palette sizes and both CSS themes', () => {
    const palettes = schemePalettes({ source: { primary: '#6750a4' }, variant: 'expressive' });
    expect(Object.values(palettes).every((palette) => palette.length === 14)).toBe(true);

    const css = themeCss({ source: { primary: '#6750a4' }, variant: 'expressive' });
    expect(css).toContain(':root {');
    expect(css).toContain('.dark {');
    expect(css).toContain('--md-sys-color-primary: #');
  });

  it('rejects malformed seed colors instead of silently generating invalid CSS', () => {
    expect(() =>
      generateScheme({ source: { primary: 'purple' }, variant: 'tonalSpot' as SchemeVariant })
    ).toThrow('Invalid M3 seed color');
  });
});
