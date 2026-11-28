import { useColorScheme } from 'react-native';

/**
 * FRESHLOOP design tokens. Leaf green is the brand color. Status colors follow a
 * traffic-light logic (fresh -> expiring soon -> needs check) so urgency reads at a glance.
 */
const light = {
  bg: '#F4F7F2',
  surface: '#FFFFFF',
  surfaceAlt: '#EDF3EB',
  border: '#DDE6DA',
  text: '#13241A',
  textMuted: '#55675B',
  textFaint: '#86958B',
  primary: '#1E8A55',
  primaryPressed: '#16703F',
  primarySoft: '#DDF2E5',
  onPrimary: '#FFFFFF',
  fresh: '#1E8A55',
  freshSoft: '#DDF2E5',
  expiring: '#A86200',
  expiringSoft: '#FFF0D4',
  danger: '#C3352B',
  dangerSoft: '#FCE4E1',
  neutral: '#647469',
  neutralSoft: '#E8EDE9',
  overlay: 'rgba(10, 25, 16, 0.45)',
};

const dark: typeof light = {
  bg: '#0E1612',
  surface: '#17221C',
  surfaceAlt: '#1E2B24',
  border: '#2A3A31',
  text: '#EAF2EC',
  textMuted: '#A7B6AC',
  textFaint: '#76877C',
  primary: '#43C383',
  primaryPressed: '#35A86E',
  primarySoft: '#1C3A2A',
  onPrimary: '#06130B',
  fresh: '#43C383',
  freshSoft: '#1C3A2A',
  expiring: '#F2B04A',
  expiringSoft: '#3A2C12',
  danger: '#F07468',
  dangerSoft: '#3D1C19',
  neutral: '#A0AFA5',
  neutralSoft: '#26322B',
  overlay: 'rgba(0, 0, 0, 0.6)',
};

export type Palette = typeof light;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 14, lg: 20, pill: 999 } as const;
export const font = {
  display: { fontSize: 28, fontWeight: '800', lineHeight: 34 },
  title: { fontSize: 20, fontWeight: '700', lineHeight: 26 },
  heading: { fontSize: 16, fontWeight: '700', lineHeight: 22 },
  body: { fontSize: 15, fontWeight: '400', lineHeight: 21 },
  label: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
  caption: { fontSize: 12, fontWeight: '500', lineHeight: 16 },
} as const;
/** Minimum touch target (Apple HIG / Material). */
export const TOUCH = 44;

export function useColors(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}
