import { describe, expect, it } from '@jest/globals';

import { palettes, type Palette } from '../theme';

/** WCAG 2.x relative luminance and contrast ratio. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

type Key = keyof Palette;
/** Every text/background pair the UI actually renders. */
const TEXT_PAIRS: [Key, Key][] = [
  ['text', 'bg'], ['text', 'surface'], ['text', 'surfaceAlt'],
  ['textMuted', 'bg'], ['textMuted', 'surface'], ['textMuted', 'surfaceAlt'],
  ['textFaint', 'bg'], ['textFaint', 'surface'], ['textFaint', 'surfaceAlt'],
  ['primary', 'bg'], ['primary', 'surface'], ['primary', 'primarySoft'],
  ['onPrimary', 'primary'], ['onPrimary', 'danger'],
  ['fresh', 'freshSoft'], ['expiring', 'expiringSoft'], ['expiring', 'surface'],
  ['danger', 'dangerSoft'], ['danger', 'surface'], ['neutral', 'neutralSoft'],
];
/** Boundaries of controls the user must find (inputs): WCAG 1.4.11 asks for 3:1. */
const UI_PAIRS: [Key, Key][] = [['inputBorder', 'surface'], ['inputBorder', 'bg']];

describe.each(Object.entries(palettes))('%s theme', (_, p) => {
  it.each(TEXT_PAIRS)('%s on %s meets 4.5:1 (WCAG AA text)', (fg, bg) => {
    expect(contrast(p[fg], p[bg])).toBeGreaterThanOrEqual(4.5);
  });
  it.each(UI_PAIRS)('%s on %s meets 3:1 (WCAG AA UI components)', (fg, bg) => {
    expect(contrast(p[fg], p[bg])).toBeGreaterThanOrEqual(3);
  });
});
